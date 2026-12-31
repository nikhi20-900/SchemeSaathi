import React from 'react';
import { EligibilityBadge } from '../components/EligibilityBadge';
import { EmptyState, ErrorState, LoadingState } from '../components/LoadingState';
import type { SchemeEligibilityResult, UserProfile, PageId, OverallStatus } from '../types';
import { displayValue, groupCriteria, STATUS_LABELS } from '../utils/presentation';

export type ResultsFilter = 'ALL' | OverallStatus;
interface Props {
  userProfile: UserProfile;
  results: SchemeEligibilityResult[];
  evaluated: boolean;
  isLoading: boolean;
  error: string | null;
  filter: ResultsFilter;
  onFilter: (filter: ResultsFilter) => void;
  onReEvaluate: () => void;
  onNavigate: (page: PageId, data?: string) => void;
}

export default function Results({
  userProfile,
  results,
  evaluated,
  isLoading,
  error,
  filter,
  onFilter,
  onReEvaluate,
  onNavigate,
}: Props) {
  const filtered = results.filter((result) => filter === 'ALL' || result.overall_status === filter);
  const options: ResultsFilter[] = ['ALL', 'ELIGIBLE', 'PARTIALLY_ELIGIBLE', 'INELIGIBLE'];
  if (results.some((r) => r.overall_status === 'ERROR')) options.push('ERROR');
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6">
      <h1 className="text-2xl font-bold">Your possible matches</h1>
      <p className="text-sm text-slate-700 mt-2 mb-5">
        These prototype comparisons use the details you entered. They are not official eligibility decisions
        or guarantees of benefits.
      </p>
      <p className="sr-only" role="status" aria-atomic="true">
        {evaluated && !isLoading && !error
          ? `${filtered.length} result${filtered.length === 1 ? '' : 's'} shown`
          : ''}
      </p>
      {isLoading ? (
        <LoadingState message="Comparing your details with scheme requirements…" />
      ) : error ? (
        <ErrorState message={error} onRetry={onReEvaluate} />
      ) : !evaluated ? (
        <EmptyState
          title="Check your details first"
          description="Enter the information you know to compare it with the scheme catalog."
          action={
            <button className="btn-primary" onClick={() => onNavigate('profile')}>
              Review my details
            </button>
          }
        />
      ) : (
        <>
          <section className="civic-card rounded-xl p-4 mb-5">
            <h2 className="font-bold mb-2">Details used for this check</h2>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm">
              {(
                [
                  ['State', userProfile.state],
                  ['Age', userProfile.age],
                  ['Category', userProfile.category],
                  ['Education', userProfile.education],
                  ['Annual income (₹)', userProfile.annual_income],
                ] as const
              ).map(([label, value]) => (
                <div key={label}>
                  <dt className="text-slate-600">{label}</dt>
                  <dd className="font-medium break-words">{displayValue(value)}</dd>
                </div>
              ))}
            </dl>
            <div className="flex flex-wrap gap-2 mt-4">
              <button className="btn-secondary" onClick={() => onNavigate('profile')}>
                Edit my details
              </button>
              <button className="btn-secondary" onClick={onReEvaluate}>
                Check again
              </button>
            </div>
          </section>
          {!results.length ? (
            <EmptyState
              title="No schemes to compare"
              description="The catalog returned no results. Try checking again or browse schemes."
              action={
                <button className="btn-primary" onClick={onReEvaluate}>
                  Check again
                </button>
              }
            />
          ) : (
            <>
              <div
                className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4"
                role="group"
                aria-label="Filter results"
              >
                {options.map((status) => (
                  <button
                    key={status}
                    type="button"
                    aria-pressed={filter === status}
                    onClick={() => onFilter(status)}
                    className={`civic-card rounded-lg p-3 text-left text-sm ${filter === status ? 'ring-2 ring-blue-800' : ''}`}
                  >
                    <strong className="block text-xl">
                      {status === 'ALL'
                        ? results.length
                        : results.filter((r) => r.overall_status === status).length}
                    </strong>
                    {status === 'ALL' ? 'All results' : STATUS_LABELS[status]}
                  </button>
                ))}
              </div>
              <p className="text-sm text-slate-600 mb-3" aria-hidden="true">
                {filtered.length} result{filtered.length === 1 ? '' : 's'} shown
              </p>
              {!filtered.length ? (
                <EmptyState
                  title="No results in this group"
                  description="Choose all results to review other schemes."
                  action={
                    <button className="btn-secondary" onClick={() => onFilter('ALL')}>
                      Show all results
                    </button>
                  }
                />
              ) : (
                <div className="space-y-4">
                  {filtered.map((result) => {
                    const groups = groupCriteria(result.criteria_results);
                    const categories = [
                      {
                        label: 'Missing information',
                        criteria: groups.missing,
                        color: 'text-amber-900 bg-amber-50',
                      },
                      { label: 'Needs review', criteria: groups.review, color: 'text-amber-900 bg-amber-50' },
                      {
                        label: 'Unmet requirements',
                        criteria: groups.unmet,
                        color: 'text-red-800 bg-red-50',
                      },
                      {
                        label: 'Matched requirements',
                        criteria: groups.matched,
                        color: 'text-green-900 bg-green-50',
                      },
                    ];
                    return (
                      <article key={result.scheme_id} className="civic-card rounded-xl p-4 sm:p-5">
                        <EligibilityBadge status={result.overall_status} />
                        <h2 className="font-bold text-lg my-2 break-words">
                          {result.scheme_name || result.scheme_id}
                        </h2>
                        {result.overall_status === 'ERROR' && (
                          <p className="text-red-800 text-sm">This scheme could not be evaluated.</p>
                        )}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 my-3">
                          {categories.map((group) => (
                            <section key={group.label} className={`rounded-lg p-3 text-sm ${group.color}`}>
                              <h3 className="font-semibold">
                                {group.label} ({group.criteria.length})
                              </h3>
                              {group.criteria.length > 0 && (
                                <ul className="list-disc pl-5 mt-1 break-words">
                                  {group.criteria.map((c, i) => (
                                    <li key={i}>{c.criterion}</li>
                                  ))}
                                </ul>
                              )}
                            </section>
                          ))}
                        </div>
                        <details className="my-3">
                          <summary className="cursor-pointer font-semibold text-blue-800 py-2">
                            Review comparison details
                          </summary>
                          <div className="space-y-2">
                            {categories.flatMap((group) =>
                              group.criteria.map((c, i) => (
                                <div
                                  key={group.label + i}
                                  className="border rounded-lg p-3 text-sm break-words"
                                >
                                  <h4 className="font-semibold">{c.criterion}</h4>
                                  <p className="text-slate-600">
                                    {group.label} · Your answer: {displayValue(c.user_value)} · Required:{' '}
                                    {displayValue(c.required_value)}
                                  </p>
                                  <p className="mt-1">{c.explanation}</p>
                                </div>
                              )),
                            )}
                          </div>
                        </details>
                        <div className="flex flex-wrap gap-2">
                          {(groups.missing.length > 0 || groups.review.length > 0) && (
                            <button className="btn-primary" onClick={() => onNavigate('profile')}>
                              Review my details
                            </button>
                          )}
                          <button
                            className="btn-secondary"
                            onClick={() => onNavigate('scheme-details', result.scheme_id)}
                          >
                            Scheme details
                          </button>
                          <button
                            className="btn-secondary"
                            onClick={() => onNavigate('evidence', result.scheme_id)}
                          >
                            Scheme sources
                          </button>
                          <button className="btn-secondary" onClick={() => onNavigate('documents')}>
                            Review documents
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
