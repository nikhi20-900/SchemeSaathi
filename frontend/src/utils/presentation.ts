import type { CriterionResult, OverallStatus } from '../types';

export function groupCriteria(criteria: CriterionResult[]) {
  return {
    missing: criteria.filter((c) => c.result === 'NEEDS_VERIFICATION' && c.user_value == null),
    review: criteria.filter((c) => c.result === 'NEEDS_VERIFICATION' && c.user_value != null),
    unmet: criteria.filter((c) => c.result === 'FAIL'),
    matched: criteria.filter((c) => c.result === 'PASS'),
  };
}

export const STATUS_LABELS: Record<OverallStatus, string> = {
  ELIGIBLE: 'Possible match',
  PARTIALLY_ELIGIBLE: 'More information needed',
  INELIGIBLE: 'Does not match',
  ERROR: 'Could not evaluate',
};

export function displayValue(value: unknown): string {
  if (value == null || value === '') return 'Not provided';
  if (Array.isArray(value)) return value.map(displayValue).join(', ');
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

export function safeSourceUrl(value?: string | null): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password
      ? url.href
      : undefined;
  } catch {
    return undefined;
  }
}

export function validateDocument(file: Pick<File, 'name' | 'size'>): string | null {
  if (!/\.(pdf|jpe?g|png)$/i.test(file.name)) return 'Choose a PDF, JPG, JPEG or PNG file.';
  if (!file.size) return 'The file is empty. Choose a different document.';
  if (file.size > 10 * 1024 * 1024) return 'The file exceeds 10 MB. Choose a smaller document.';
  return null;
}

export function comparisonLabel(status: string): string {
  return (
    (
      {
        VERIFIED: 'Profile fields match',
        MATCH: 'Matches profile',
        MISMATCH: 'Difference found',
        MISSING: 'Missing profile details',
        NOT_FOUND: 'Not provided in profile',
        NEEDS_REVIEW: 'Review needed',
      } as Record<string, string>
    )[status] ?? 'Review needed'
  );
}
