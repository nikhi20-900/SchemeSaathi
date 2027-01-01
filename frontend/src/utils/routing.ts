import type { PageId } from '../types';

export type AppLocation = { page: PageId; schemeId?: string };

export function parseHashLocation(hash: string): AppLocation {
  const cleaned = hash.replace(/^#/, '').split('?')[0].replace(/\/+$/, '') || '/';
  if (cleaned === '/overview') return { page: 'overview' };
  if (cleaned === '/settings') return { page: 'settings' };
  if (cleaned === '/help') return { page: 'help' };
  if (cleaned === '/signin') return { page: 'signin' };
  if (cleaned === '/signup') return { page: 'signup' };
  if (cleaned === '/forgot') return { page: 'forgot' };
  if (cleaned === '/verify') return { page: 'verify' };
  if (cleaned === '/reset') return { page: 'reset' };
  if (cleaned === '/welcome') return { page: 'welcome' };
  if (cleaned === '/') return { page: 'home' };
  if (cleaned === '/schemes') return { page: 'schemes' };
  if (cleaned === '/profile') return { page: 'profile' };
  if (cleaned === '/results') return { page: 'results' };
  if (cleaned === '/documents') return { page: 'documents' };
  if (cleaned === '/assistant') return { page: 'assistant' };

  const evidenceMatch = cleaned.match(/^\/schemes\/([^/]+)\/evidence$/);
  if (evidenceMatch) {
    try {
      return { page: 'evidence', schemeId: decodeURIComponent(evidenceMatch[1]) };
    } catch {
      return { page: 'schemes' };
    }
  }

  const schemeMatch = cleaned.match(/^\/schemes\/([^/]+)$/);
  if (schemeMatch) {
    try {
      return { page: 'scheme-details', schemeId: decodeURIComponent(schemeMatch[1]) };
    } catch {
      return { page: 'schemes' };
    }
  }

  return { page: 'home' };
}

export function locationToHash(loc: AppLocation): string {
  switch (loc.page) {
    case 'overview':
    case 'settings':
    case 'help':
    case 'signin':
    case 'signup':
    case 'forgot':
    case 'verify':
    case 'reset':
    case 'welcome':
      return '#/' + loc.page;
    case 'home':
      return '#/';
    case 'schemes':
      return '#/schemes';
    case 'profile':
      return '#/profile';
    case 'results':
      return '#/results';
    case 'documents':
      return '#/documents';
    case 'assistant':
      return '#/assistant';
    case 'scheme-details':
      return loc.schemeId ? `#/schemes/${encodeURIComponent(loc.schemeId)}` : '#/schemes';
    case 'evidence':
      return loc.schemeId ? `#/schemes/${encodeURIComponent(loc.schemeId)}/evidence` : '#/schemes';
  }
}
