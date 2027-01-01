/**
 * TypeScript Type Definitions for SchemeSaathi.
 * Managed by: Member 4 (Frontend + Integration)
 */

// ─── User Profile ───────────────────────────────────────

export interface UserProfile {
  id?: string | number;
  name?: string;
  age?: number;
  state?: string;
  district?: string;
  education?: string;
  course?: string;
  annual_income?: number;
  student_status?: boolean;
  category?: string;
  [key: string]: any; // Allow extra fields for eligibility
}

/** In-session profile answers; omitted values remain unknown to eligibility checks. */
export type UserProfileDraft = UserProfile;

// ─── Schemes ────────────────────────────────────────────

export interface EligibilityRule {
  field: string;
  operator: string;
  value: any;
  description?: string;
}

export interface Scheme {
  id: string;
  name: string;
  department: string;
  state: string;
  description: string;
  benefits: string;
  source_url?: string;
  source_title?: string;
  last_verified?: string;
  required_documents?: string[];
  eligibility_rules?: EligibilityRule[];
}

// ─── Eligibility ────────────────────────────────────────

export type CriterionVerdict = 'PASS' | 'FAIL' | 'NEEDS_VERIFICATION';
export type OverallStatus = 'ELIGIBLE' | 'INELIGIBLE' | 'PARTIALLY_ELIGIBLE' | 'ERROR';

export interface CriterionResult {
  criterion: string;
  result: CriterionVerdict;
  user_value: any;
  required_value: any;
  explanation: string;
}

export interface SchemeEligibilityResult {
  scheme_id: string;
  scheme_name: string;
  overall_status: OverallStatus;
  criteria_results: CriterionResult[];
  message?: string;
}

export interface EligibilityCheckResponse {
  results: SchemeEligibilityResult[];
  total_schemes_evaluated: number;
  summary: string;
}

// ─── Documents ──────────────────────────────────────────

export interface DocumentVerification {
  document_id: string;
  document_type: string;
  status: 'VERIFIED' | 'MISMATCH' | 'NEEDS_REVIEW';
  summary: string;
  extracted_fields?: Record<string, string>;
  confidence?: number;
}

// ─── Assistant ──────────────────────────────────────────

export interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
  sources?: EvidenceSource[];
}

export interface EvidenceSource {
  title: string;
  url?: string | null;
  quote?: string;
  scheme_name?: string;
  section_title?: string;
  scheme_id?: string;
}

// ─── UI State ───────────────────────────────────────────

export type PageId =
  | 'home'
  | 'overview'
  | 'settings'
  | 'help'
  | 'signin'
  | 'signup'
  | 'forgot'
  | 'verify'
  | 'reset'
  | 'welcome'

  | 'profile'
  | 'schemes'
  | 'scheme-details'
  | 'assistant'
  | 'results'
  | 'documents'
  | 'evidence';

export interface NavigationState {
  currentPage: PageId;
  selectedSchemeId?: string;
  selectedDocumentId?: string;
}

export type AssistantLanguage = 'en' | 'hi' | 'kn';
export interface ConversationTurn {
  role: 'user' | 'assistant';
  content: string;
}
export interface AssistantOptions {
  language: AssistantLanguage;
  state?: string;
  category?: string;
  conversation_history: ConversationTurn[];
}
export interface SourceCitation {
  scheme_id: string;
  scheme_name: string;
  source_title?: string | null;
  source_url?: string | null;
  section_title?: string | null;
  matched_snippet?: string | null;
}
export interface AssistantResponse {
  query: string;
  language: AssistantLanguage;
  response: string;
  /** Optional for older deployments; absence must not be treated as generated. */
  response_mode?: 'generated' | 'retrieved_fallback';
  response_language?: AssistantLanguage;
  sources: SourceCitation[];
  disclaimer: string;
}
