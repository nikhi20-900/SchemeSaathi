import React, { useState, useEffect } from 'react';
import { Search, Filter } from 'lucide-react';
import { SchemeCard } from '../components/SchemeCard';
import { LoadingState } from '../components/LoadingState';
import { ErrorState, EmptyState } from '../components/LoadingState';
import { fetchSchemes, MOCK_SCHEMES } from '../services/api';
import type { Scheme, PageId } from '../types';

import { topics, type Filter as CatalogFilter } from './Home';
interface SchemesProps {
  request: CatalogFilter;
  onNavigate: (page: PageId, data?: any) => void;
}

export default function Schemes({ onNavigate, request }: SchemesProps) {
  const [schemes, setSchemes] = useState<Scheme[]>([]);
  const [loading, setLoading] = useState(true);
  const [usingExampleData, setUsingExampleData] = useState(false);
  const [search, setSearch] = useState(request.query);
  const [topic, setTopic] = useState(request.topic);
  const [sort, setSort] = useState('default');
  const [grid, setGrid] = useState(false);
  useEffect(() => {
    setSearch(request.query);
    setTopic(request.topic);
    setStateFilter('all');
  }, [request]);
  const [stateFilter, setStateFilter] = useState<string>('all');

  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(false);
    setUsingExampleData(false);
    setStateFilter('all');
    fetchSchemes()
      .then((data) => {
        if (active) setSchemes(data.schemes);
      })
      .catch(() => {
        if (active) {
          setError(true);
          setSchemes([]);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  const states = ['all', ...Array.from(new Set(schemes.map((s) => s.state)))];

  const filtered = schemes.filter((s) => {
    const matchesSearch =
      !search ||
      s.name.toLowerCase().includes(search.toLowerCase()) ||
      (s.description || '').toLowerCase().includes(search.toLowerCase()) ||
      (s.department || '').toLowerCase().includes(search.toLowerCase());
    const matchesState = stateFilter === 'all' || s.state === stateFilter;
    const category = topics.find((t) => t.label === topic);
    return (
      matchesSearch &&
      matchesState &&
      (!category || category.match.test([s.name, s.department, s.description].join(' ')))
    );
  });
  if (sort !== 'default') filtered.sort((a, b) => a.name.localeCompare(b.name) * (sort === 'az' ? 1 : -1));

  if (loading) return <LoadingState message="Loading government schemes…" />;

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 mb-1">Find schemes</h1>
        {error && !usingExampleData && (
          <>
            <ErrorState
              message="Could not load the scheme catalog."
              onRetry={() => setAttempt((n) => n + 1)}
            />
            <button
              className="btn-secondary mb-4"
              onClick={() => {
                setSchemes(MOCK_SCHEMES);
                setUsingExampleData(true);
              }}
            >
              Browse demo examples instead
            </button>
          </>
        )}
        {usingExampleData && (
          <p
            role="status"
            className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900"
          >
            Demo examples — the live catalog could not be reached. Opening details requires a working
            connection.
            <button className="underline font-semibold ml-2" onClick={() => setAttempt((n) => n + 1)}>
              Retry live catalog
            </button>
          </p>
        )}
        <p className="text-sm text-slate-700 mb-6">
          Browse Karnataka and central government schemes. Search by scheme name, purpose, or department, then
          open a scheme to review its requirements and source.
        </p>

        {/* Search & Filter */}
        <div className="flex flex-col sm:flex-row gap-3 mb-6">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-600" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search schemes by name, purpose, or department"
              placeholder="Search schemes by name, purpose, or department"
              className="input-field !pl-10"
            />
          </div>
          <div className="relative">
            <Filter className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-600" />
            <select
              value={stateFilter}
              onChange={(e) => setStateFilter(e.target.value)}
              aria-label="Filter schemes by state"
              className="select-field !pl-10 !pr-8"
            >
              {states.map((s) => (
                <option key={s} value={s}>
                  {s === 'all' ? 'All States' : s}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="filters">
          <select
            aria-label="Scheme category"
            className="select-field"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
          >
            <option value="">All categories</option>
            {topics.map((t) => (
              <option key={t.label}>{t.label}</option>
            ))}
          </select>
          <select
            className="select-field"
            aria-label="Sort schemes"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
          >
            <option value="default">Catalog order</option>
            <option value="az">Name A–Z</option>
            <option value="za">Name Z–A</option>
          </select>
          <button className="btn-secondary" aria-pressed={grid} onClick={() => setGrid(!grid)}>
            {grid ? 'List view' : 'Grid view'}
          </button>
          {(search || topic || stateFilter !== 'all') && (
            <button
              className="text-link"
              onClick={() => {
                setTopic('');
                setSearch('');
                setStateFilter('all');
              }}
            >
              Clear filters
            </button>
          )}
        </div>
        <p aria-live="polite" className="text-sm text-slate-700 mb-4">
          {filtered.length} scheme{filtered.length !== 1 ? 's' : ''} found
        </p>

        {/* Scheme list */}
        {error && !usingExampleData ? null : filtered.length === 0 ? (
          <EmptyState title="No schemes found" description="Try adjusting your search or filter criteria." />
        ) : (
          <div className={grid ? 'grid gap-3 sm:grid-cols-2' : 'space-y-3'}>
            {filtered.map((scheme, i) => (
              <div key={scheme.id}>
                <SchemeCard scheme={scheme} onClick={() => onNavigate('scheme-details', scheme.id)} />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
