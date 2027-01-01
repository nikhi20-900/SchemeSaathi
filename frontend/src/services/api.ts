/**
 * Frontend API Service Client.
 * Owned by: Member 4 (Frontend + Integration)
 *
 * Interfaces with FastAPI backend endpoints.
 * Uses mock data as fallback when backend is unavailable.
 */

import type {
  UserProfile,
  Scheme,
  EligibilityCheckResponse,
  SchemeEligibilityResult,
  AssistantOptions, AssistantResponse, EvidenceSource,
} from '../types';

const API_BASE = '/api';
let anonymousSessionPromise: Promise<void> | null = null;
const sessionInvalidationListeners = new Set<() => void>();

export function subscribeSessionInvalidation(listener: () => void) {
  sessionInvalidationListeners.add(listener);
  return () => { sessionInvalidationListeners.delete(listener); };
}

const SESSION_CHANGED = 'Your session changed. Review your details again before retrying.';

function recoverAnonymousSession(previous: Promise<void>): Promise<void> {
  if (anonymousSessionPromise === previous) {
    anonymousSessionPromise = null;
    // Clear in-memory citizen data as soon as an invalid session is observed.
    const replacement = initializeAnonymousSession();
    sessionInvalidationListeners.forEach(listener => listener());
    return replacement;
  }
  return initializeAnonymousSession();
}

async function readErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const payload = await res.json();
    if (typeof payload.detail === 'string') return payload.detail;
  } catch {
    // Use the status-based message when the server response is not JSON.
  }
  return fallback;
}

function initializeAnonymousSession(): Promise<void> {
  if (!anonymousSessionPromise) {
    anonymousSessionPromise = fetch(`${API_BASE}/auth/session`, {
      method: 'POST',
      credentials: 'include',
    }).then(async res => {
      if (!res.ok) {
        throw new Error(await readErrorMessage(res, `Session setup failed (${res.status}).`));
      }
    }).catch(error => {
      anonymousSessionPromise = null;
      throw error instanceof TypeError ? new Error('Could not connect to SchemeSaathi. Check your connection and try again.') : error;
    });
  }
  return anonymousSessionPromise;
}

// ─── Generic fetch wrapper ──────────────────────────────

async function apiFetch<T>(
  url: string,
  options?: RequestInit,
  requiresSession = false,
): Promise<T> {
  const session = requiresSession ? initializeAnonymousSession() : null;
  if (session) await session;
  if (session && session !== anonymousSessionPromise) throw new Error(SESSION_CHANGED);

  const headers = new Headers(options?.headers);
  if (!headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const send = () => fetch(url, {
    ...options,
    headers,
    credentials: 'include',
  });

  let res: Response;
  try {
    res = await send();
  } catch {
    throw new Error('Could not connect to SchemeSaathi. Check your connection and try again.');
  }

  if (session && res.status === 401) {
    // A replacement session may belong to a new anonymous user. Require a
    // deliberate retry, especially for citizen-data writes.
    await recoverAnonymousSession(session);
    throw new Error(SESSION_CHANGED);
  }

  if (session && session !== anonymousSessionPromise) throw new Error(SESSION_CHANGED);
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, `Request failed (${res.status}). Please try again.`));
  }

  const data = await res.json() as T;
  if (session && session !== anonymousSessionPromise) throw new Error(SESSION_CHANGED);
  return data;
}

// ─── Health ─────────────────────────────────────────────

export async function fetchHealth() {
  return apiFetch<{ status: string; service: string }>('/health');
}

// ─── Profile ────────────────────────────────────────────

export async function fetchProfile(): Promise<UserProfile> {
  return apiFetch<UserProfile>(`${API_BASE}/profile`, undefined, true);
}

export async function saveProfile(profile: UserProfile): Promise<UserProfile> {
  return apiFetch<UserProfile>(`${API_BASE}/profile`, {
    method: 'POST',
    body: JSON.stringify(profile),
  }, true);
}

// ─── Schemes ────────────────────────────────────────────

export async function fetchSchemes(): Promise<{ schemes: Scheme[]; total: number }> {
  return apiFetch<{ schemes: Scheme[]; total: number }>(`${API_BASE}/eligibility/schemes`);
}

export async function fetchSchemeById(schemeId: string): Promise<Scheme> {
  return apiFetch<Scheme>(`${API_BASE}/eligibility/schemes/${encodeURIComponent(schemeId)}`);
}

// ─── Eligibility ────────────────────────────────────────

export async function checkEligibility(
  userProfile: Record<string, any>,
  schemeId?: string,
): Promise<EligibilityCheckResponse> {
  return apiFetch<EligibilityCheckResponse>(`${API_BASE}/eligibility/check`, {
    method: 'POST',
    body: JSON.stringify({
      user_profile: userProfile,
      scheme_id: schemeId || null,
    }),
  });
}

// ─── Assistant ──────────────────────────────────────────

export async function queryAssistant(query: string, options: AssistantOptions) {
  return apiFetch<AssistantResponse>(`${API_BASE}/assistant/query`, {
    method: 'POST',
    body: JSON.stringify({ query, ...options }),
  });
}

export async function fetchSchemeEvidence(schemeId: string): Promise<EvidenceSource[]> {
  const data = await apiFetch<{ evidence: Array<{ scheme_id: string; source_title?: string; source_url?: string; content?: string; page_or_section?: string }> }>(
    `${API_BASE}/schemes/${encodeURIComponent(schemeId)}/evidence`);
  return data.evidence.map(record => ({
    title: record.source_title || 'Untitled source',
    url: record.source_url,
    quote: record.content,
    scheme_id: record.scheme_id,
    section_title: record.page_or_section,
  }));
}

// ─── Documents ──────────────────────────────────────────

export interface DocumentUploadResult {
  document_id: string;
  filename: string;
  document_type: string;
  verification_status: 'VERIFIED' | 'MISMATCH' | 'MISSING' | 'NEEDS_REVIEW';
  extracted_data: Record<string, unknown>;
  profile_comparison: Array<{
    field_name: string;
    extracted_value: unknown;
    profile_value: unknown;
    match: boolean;
    status: string;
  }>;
  summary: string;
}

export async function uploadDocument(
  file: File, onProgress?: (stage: 'upload' | 'processing', percent?: number) => void,
): Promise<DocumentUploadResult> {
  const formData = new FormData();
  formData.append('file', file);
  const session = initializeAnonymousSession();
  await session;
  if (session !== anonymousSessionPromise) throw new Error(SESSION_CHANGED);
  const send = (): Promise<{ status: number; body: any }> => new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API_BASE}/documents/upload`);
    xhr.withCredentials = true;
    xhr.responseType = 'json';
    xhr.timeout = 120_000;
    onProgress?.('upload');
    xhr.upload.onprogress = event => onProgress?.('upload', event.lengthComputable ? Math.round(event.loaded / event.total * 100) : undefined);
    xhr.upload.onload = () => onProgress?.('processing');
    xhr.onerror = () => reject(new Error('Could not connect to SchemeSaathi. Check your connection and try again.'));
    xhr.ontimeout = () => reject(new Error('No response received in time. The server may still be processing the file.'));
    xhr.onload = () => resolve({ status: xhr.status, body: xhr.response });
    xhr.send(formData);
  });
  const response = await send();
  if (response.status === 401) {
    await recoverAnonymousSession(session);
    throw new Error(SESSION_CHANGED);
  }
  if (session !== anonymousSessionPromise) throw new Error(SESSION_CHANGED);
  if (response.status < 200 || response.status >= 300) {
    throw new Error(typeof response.body?.detail === 'string' ? response.body.detail : `Upload failed (${response.status}). Choose a document to try again.`);
  }
  if (!response.body || !Array.isArray(response.body.profile_comparison) || !response.body.extracted_data) {
    throw new Error('The server returned an incomplete document review.');
  }
  return response.body as DocumentUploadResult;
}

// ─── Mock Data (fallback when backend is unavailable) ───

export const MOCK_PROFILE: UserProfile = {
  name: 'Nikhil Kumar',
  age: 20,
  state: 'Karnataka',
  district: 'Bengaluru Urban',
  education: 'Undergraduate',
  course: 'BCA',
  annual_income: 240000,
  student_status: true,
  category: '2A',
};

export const MOCK_SCHEMES: Scheme[] = [
  {
    id: 'KA-SCHOLARSHIP-001',
    name: 'Karnataka Post-Matric Scholarship for OBC Students',
    department: 'Department of Backward Classes and Minorities',
    state: 'Karnataka',
    description: 'Scholarship for OBC students pursuing post-matric education in Karnataka with family income below ₹2,50,000 per annum.',
    benefits: 'Full tuition fees + maintenance allowance',
    eligibility_rules: [
      { field: 'age', operator: '>=', value: 17, description: 'Minimum Age' },
      { field: 'age', operator: '<=', value: 35, description: 'Maximum Age' },
      { field: 'state', operator: 'in', value: ['Karnataka'], description: 'State' },
      { field: 'education', operator: 'in', value: ['Undergraduate', 'Postgraduate', 'Diploma', 'Professional'], description: 'Education Level' },
      { field: 'annual_income', operator: '<=', value: 250000, description: 'Annual Family Income' },
      { field: 'category', operator: 'in', value: ['OBC', '2A', '2B', '3A', '3B'], description: 'Category' },
      { field: 'student_status', operator: 'equals', value: true, description: 'Currently Enrolled Student' },
      { field: 'domicile_certificate', operator: 'equals', value: true, description: 'Domicile Certificate' },
    ],
  },
  {
    id: 'IN-PMKVY-001',
    name: 'Pradhan Mantri Kaushal Vikas Yojana (PMKVY)',
    department: 'Ministry of Skill Development and Entrepreneurship',
    state: 'All India',
    description: 'Skill certification and training scheme for Indian youth aged 15–45 to improve employability.',
    benefits: 'Free skill training + certification + monetary reward',
    eligibility_rules: [
      { field: 'age', operator: '>=', value: 15, description: 'Minimum Age' },
      { field: 'age', operator: '<=', value: 45, description: 'Maximum Age' },
      { field: 'nationality', operator: 'equals', value: 'Indian', description: 'Nationality' },
      { field: 'aadhaar_linked', operator: 'equals', value: true, description: 'Aadhaar Linked' },
    ],
  },
  {
    id: 'IN-PMAY-001',
    name: 'Pradhan Mantri Awas Yojana – Gramin (PMAY-G)',
    department: 'Ministry of Rural Development',
    state: 'All India',
    description: 'Housing subsidy for economically weaker sections in rural areas with household income up to ₹3,00,000.',
    benefits: '₹1,20,000 (plain areas) / ₹1,30,000 (hilly areas) subsidy',
    eligibility_rules: [
      { field: 'annual_income', operator: '<=', value: 300000, description: 'Annual Household Income' },
      { field: 'area_type', operator: 'equals', value: 'Rural', description: 'Area Type' },
      { field: 'owns_pucca_house', operator: 'equals', value: false, description: 'Does Not Own Pucca House' },
      { field: 'category', operator: 'in', value: ['SC', 'ST', 'OBC', 'EWS', '2A', '2B', '3A', '3B'], description: 'Category' },
    ],
  },
  {
    id: 'KA-FARM-001',
    name: 'Karnataka Raitha Siri Scheme',
    department: 'Department of Agriculture, Karnataka',
    state: 'Karnataka',
    description: 'Crop loan interest subvention for small and marginal farmers in Karnataka holding up to 5 acres of land.',
    benefits: '0% interest on crop loans up to ₹3,00,000',
    eligibility_rules: [
      { field: 'state', operator: 'equals', value: 'Karnataka', description: 'State' },
      { field: 'occupation', operator: 'equals', value: 'Farmer', description: 'Occupation' },
      { field: 'land_holding_acres', operator: '<=', value: 5, description: 'Land Holding (acres)' },
      { field: 'has_bank_account', operator: 'equals', value: true, description: 'Has Bank Account' },
    ],
  },
];

export const MOCK_ELIGIBILITY_RESULTS: SchemeEligibilityResult[] = [
  {
    scheme_id: 'KA-SCHOLARSHIP-001',
    scheme_name: 'Karnataka Post-Matric Scholarship for OBC Students',
    overall_status: 'PARTIALLY_ELIGIBLE',
    criteria_results: [
      { criterion: 'Minimum Age', result: 'PASS', user_value: 20, required_value: 17, explanation: 'Minimum Age: 20 satisfies >= 17.' },
      { criterion: 'Maximum Age', result: 'PASS', user_value: 20, required_value: 35, explanation: 'Maximum Age: 20 satisfies <= 35.' },
      { criterion: 'State', result: 'PASS', user_value: 'Karnataka', required_value: ['Karnataka'], explanation: 'State: Karnataka satisfies in [Karnataka].' },
      { criterion: 'Education Level', result: 'PASS', user_value: 'Undergraduate', required_value: ['Undergraduate', 'Postgraduate'], explanation: 'Education Level: Undergraduate satisfies in [Undergraduate, Postgraduate].' },
      { criterion: 'Annual Family Income', result: 'PASS', user_value: 240000, required_value: 250000, explanation: 'Annual Family Income: 240000 satisfies <= 250000.' },
      { criterion: 'Category', result: 'PASS', user_value: '2A', required_value: ['OBC', '2A', '2B'], explanation: 'Category: 2A satisfies in [OBC, 2A, 2B].' },
      { criterion: 'Currently Enrolled Student', result: 'PASS', user_value: true, required_value: true, explanation: 'Student Status: true satisfies equals true.' },
      { criterion: 'Domicile Certificate', result: 'NEEDS_VERIFICATION', user_value: null, required_value: true, explanation: "Profile field 'domicile_certificate' is missing. Please provide this information for verification." },
    ],
  },
  {
    scheme_id: 'IN-PMKVY-001',
    scheme_name: 'Pradhan Mantri Kaushal Vikas Yojana (PMKVY)',
    overall_status: 'PARTIALLY_ELIGIBLE',
    criteria_results: [
      { criterion: 'Minimum Age', result: 'PASS', user_value: 20, required_value: 15, explanation: 'Minimum Age: 20 satisfies >= 15.' },
      { criterion: 'Maximum Age', result: 'PASS', user_value: 20, required_value: 45, explanation: 'Maximum Age: 20 satisfies <= 45.' },
      { criterion: 'Nationality', result: 'NEEDS_VERIFICATION', user_value: null, required_value: 'Indian', explanation: "Profile field 'nationality' is missing." },
      { criterion: 'Aadhaar Linked', result: 'NEEDS_VERIFICATION', user_value: null, required_value: true, explanation: "Profile field 'aadhaar_linked' is missing." },
    ],
  },
  {
    scheme_id: 'IN-PMAY-001',
    scheme_name: 'Pradhan Mantri Awas Yojana – Gramin (PMAY-G)',
    overall_status: 'PARTIALLY_ELIGIBLE',
    criteria_results: [
      { criterion: 'Annual Household Income', result: 'PASS', user_value: 240000, required_value: 300000, explanation: 'Income satisfies <= 300000.' },
      { criterion: 'Area Type', result: 'NEEDS_VERIFICATION', user_value: null, required_value: 'Rural', explanation: "Profile field 'area_type' is missing." },
      { criterion: 'Does Not Own Pucca House', result: 'NEEDS_VERIFICATION', user_value: null, required_value: false, explanation: "Profile field 'owns_pucca_house' is missing." },
      { criterion: 'Category', result: 'PASS', user_value: '2A', required_value: ['SC', 'ST', 'OBC', 'EWS', '2A'], explanation: 'Category: 2A satisfies in list.' },
    ],
  },
  {
    scheme_id: 'KA-FARM-001',
    scheme_name: 'Karnataka Raitha Siri Scheme',
    overall_status: 'INELIGIBLE',
    criteria_results: [
      { criterion: 'State', result: 'PASS', user_value: 'Karnataka', required_value: 'Karnataka', explanation: 'State matches.' },
      { criterion: 'Occupation', result: 'FAIL', user_value: null, required_value: 'Farmer', explanation: "Profile field 'occupation' is missing." },
      { criterion: 'Land Holding (acres)', result: 'NEEDS_VERIFICATION', user_value: null, required_value: 5, explanation: "Profile field 'land_holding_acres' is missing." },
      { criterion: 'Has Bank Account', result: 'NEEDS_VERIFICATION', user_value: null, required_value: true, explanation: "Profile field 'has_bank_account' is missing." },
    ],
  },
];
