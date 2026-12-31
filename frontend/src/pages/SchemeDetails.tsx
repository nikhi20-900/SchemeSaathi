import React, { useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import type { Scheme, PageId } from '../types';
import { fetchSchemeById } from '../services/api';
import { ErrorState, LoadingState } from '../components/LoadingState';
import { displayValue, safeSourceUrl } from '../utils/presentation';

interface Props {
  schemeId: string;
  onNavigate: (page: PageId, data?: string) => void;
  onCheckMatches: () => void;
  onBack: () => void;
}

export default function SchemeDetails({ schemeId, onNavigate, onCheckMatches, onBack }: Props) {
  const [scheme, setScheme] = useState<Scheme | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setScheme(null);
    setError('');
    fetchSchemeById(schemeId)
      .then((data) => {
        if (data.id !== schemeId) throw new Error('The returned scheme does not match the selected scheme.');
        if (active) setScheme(data);
      })
      .catch((e) => {
        if (active) setError(e instanceof Error ? e.message : 'Could not load this scheme.');
      });
    return () => {
      active = false;
    };
  }, [schemeId, attempt]);

  const sourceUrl = safeSourceUrl(scheme?.source_url);
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6">
      <button onClick={onBack} className="btn-secondary mb-4">
        <ArrowLeft aria-hidden="true" size={16} /> Back
      </button>
      {error ? (
        <ErrorState message={error} onRetry={() => setAttempt((n) => n + 1)} />
      ) : !scheme ? (
        <LoadingState message="Loading selected scheme…" />
      ) : (
        <>
          <h1 className="text-2xl font-bold break-words">{scheme.name}</h1>
          <p className="text-sm text-slate-600 mt-1">
            {scheme.department} · {scheme.state}
          </p>
          <p className="mt-4 text-slate-700">{scheme.description}</p>
          <p
            role="note"
            className="my-4 rounded-lg bg-amber-50 border border-amber-200 p-3 text-sm text-amber-950"
          >
            Prototype catalog information, not an official decision. Confirm requirements with the scheme
            authority.
          </p>
          <section className="civic-card rounded-xl p-5 my-4">
            <h2 className="font-bold mb-2">Potential benefits</h2>
            <p>{scheme.benefits || 'No benefit information provided.'}</p>
          </section>
          <section className="civic-card rounded-xl p-5 my-4">
            <h2 className="font-bold mb-3">Requirements</h2>
            {scheme.eligibility_rules?.length ? (
              <dl className="divide-y divide-slate-200">
                {scheme.eligibility_rules.map((rule, i) => (
                  <div key={i} className="py-3 break-words">
                    <dt className="font-semibold">{rule.description || rule.field.replace(/_/g, ' ')}</dt>
                    <dd className="text-sm text-slate-700">
                      {rule.operator} {displayValue(rule.value)}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p>No structured requirements available.</p>
            )}
            {scheme.required_documents?.length ? (
              <>
                <h3 className="font-semibold mt-4">Required documents</h3>
                <ul className="list-disc pl-5">
                  {scheme.required_documents.map((doc) => (
                    <li key={doc}>{doc}</li>
                  ))}
                </ul>
              </>
            ) : null}
          </section>
          <div className="flex flex-wrap gap-2">
            <button className="btn-primary" onClick={onCheckMatches}>
              See possible matches
            </button>
            <button className="btn-secondary" onClick={() => onNavigate('evidence', scheme.id)}>
              Review scheme sources
            </button>
            {sourceUrl && (
              <a className="btn-secondary" href={sourceUrl} target="_blank" rel="noopener noreferrer">
                Open source portal (new tab)
              </a>
            )}
          </div>
        </>
      )}
    </div>
  );
}
