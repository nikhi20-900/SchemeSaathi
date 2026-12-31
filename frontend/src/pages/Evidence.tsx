import React, { useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { fetchSchemeEvidence } from '../services/api';
import { EvidenceCard } from '../components/EvidenceCard';
import { EmptyState, ErrorState, LoadingState } from '../components/LoadingState';
import type { EvidenceSource } from '../types';

export default function Evidence({ schemeId, onBack }: { schemeId: string; onBack: () => void }) {
  const [sources, setSources] = useState<EvidenceSource[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setSources([]);
    fetchSchemeEvidence(schemeId)
      .then((data) => {
        if (active) setSources(data);
      })
      .catch(() => {
        if (active) setError('Could not load sources for this scheme.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [schemeId, attempt]);
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6">
      <button className="btn-secondary mb-4" onClick={onBack}>
        <ArrowLeft aria-hidden="true" size={16} /> Back
      </button>
      <h1 className="text-2xl font-bold mb-2">Scheme sources</h1>
      <p className="text-slate-700 mb-5">
        References for {schemeId}. Confirm current requirements on the linked portal; review dates are not
        available.
      </p>
      {loading ? (
        <LoadingState message="Loading scheme sources…" />
      ) : error ? (
        <ErrorState message={error} onRetry={() => setAttempt((n) => n + 1)} />
      ) : sources.length ? (
        <div className="space-y-3">
          {sources.map((source, i) => (
            <EvidenceCard key={i} evidence={source} />
          ))}
        </div>
      ) : (
        <EmptyState
          title="No sources available"
          description="The catalog does not currently provide source records for this scheme. Check with the responsible department."
        />
      )}
    </div>
  );
}
