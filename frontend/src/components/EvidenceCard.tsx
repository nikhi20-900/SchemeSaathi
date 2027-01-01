import React from 'react';
import { ExternalLink } from 'lucide-react';
import type { EvidenceSource } from '../types';
import { safeSourceUrl } from '../utils/presentation';

export const EvidenceCard: React.FC<{ evidence: EvidenceSource }> = ({ evidence }) => {
  const url = safeSourceUrl(evidence.url);
  return (
    <article className="rounded-lg border border-slate-200 bg-white p-4 min-w-0 break-words">
      {evidence.scheme_name && (
        <p className="text-xs font-semibold text-slate-600 mb-1">{evidence.scheme_name}</p>
      )}
      <h3 className="text-sm font-semibold text-slate-900">{evidence.title}</h3>
      {evidence.section_title && <p className="text-xs text-slate-600 mt-1">{evidence.section_title}</p>}
      {evidence.quote && (
        <blockquote className="mt-2 border-l-2 border-slate-300 pl-3 text-sm text-slate-700 whitespace-pre-wrap">
          {evidence.quote}
        </blockquote>
      )}
      {url ? (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 min-h-11 text-sm font-semibold text-blue-800 underline"
          aria-label={`Open source: ${evidence.title} (new tab)`}
        >
          Open source <ExternalLink aria-hidden="true" className="w-4 h-4" />
        </a>
      ) : (
        <p className="mt-2 text-xs text-slate-600">No source URL provided.</p>
      )}
    </article>
  );
};
