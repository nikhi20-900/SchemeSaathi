import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Navbar } from './components/Navbar';
import { LoadingState, ErrorState } from './components/LoadingState';
import Home from './pages/Home';
import Profile from './pages/Profile';
import Schemes from './pages/Schemes';
import SchemeDetails from './pages/SchemeDetails';
import Assistant from './pages/Assistant';
import Documents from './pages/Documents';
import Results, { type ResultsFilter } from './pages/Results';
import Evidence from './pages/Evidence';
import { checkEligibility, fetchProfile, saveProfile } from './services/api';
import type { PageId, UserProfile, SchemeEligibilityResult } from './types';

type Location = { page: PageId; schemeId?: string };
const PAGE_TITLES: Record<string, string> = {
  home: 'Home',
  schemes: 'Find schemes',
  profile: 'My details',
  documents: 'Your documents',
  assistant: 'Ask about schemes',
  results: 'Your possible matches',
  'scheme-details': 'Scheme details',
  evidence: 'Scheme sources',
};
export const App: React.FC = () => {
  const [location, setLocation] = useState<Location>({ page: 'home' });
  const [hasVisitedSchemes, setHasVisitedSchemes] = useState(false);
  const [backStack, setBackStack] = useState<Location[]>([]);
  const [userProfile, setUserProfile] = useState<UserProfile>({});
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileError, setProfileError] = useState(false);
  const [profileAttempt, setProfileAttempt] = useState(0);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [evaluated, setEvaluated] = useState(false);
  const [evaluationError, setEvaluationError] = useState<string | null>(null);
  const [evaluationResults, setEvaluationResults] = useState<SchemeEligibilityResult[]>([]);
  const [filter, setFilter] = useState<ResultsFilter>('ALL');
  const mainRef = useRef<HTMLElement>(null);
  const previousLocation = useRef(location);
  const evaluationSequence = useRef(0);
  const activeTab = location.page;

  useEffect(() => {
    let active = true;
    setProfileLoading(true);
    setProfileError(false);
    fetchProfile()
      .then((profile) => {
        if (active) setUserProfile(profile);
      })
      .catch(() => {
        if (active) setProfileError(true);
      })
      .finally(() => {
        if (active) setProfileLoading(false);
      });
    return () => {
      active = false;
    };
  }, [profileAttempt]);

  useEffect(() => {
    if (location.page === 'schemes') setHasVisitedSchemes(true);
    document.title = `${PAGE_TITLES[location.page] ?? 'Scheme guide'} | SchemeSaathi`;
    // Keep the first Tab on the skip link; move focus only after navigation.
    if (previousLocation.current !== location) {
      mainRef.current?.focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
    previousLocation.current = location;
  }, [location]);

  const runEvaluation = async (profile: UserProfile = userProfile) => {
    const sequence = ++evaluationSequence.current;
    setIsEvaluating(true);
    setEvaluationError(null);
    setEvaluationResults([]);
    try {
      const response = await checkEligibility(profile);
      if (sequence === evaluationSequence.current) {
        setEvaluationResults(response.results || []);
        setEvaluated(true);
      }
    } catch {
      if (sequence === evaluationSequence.current)
        setEvaluationError('Eligibility results could not be loaded. Check your connection and try again.');
    } finally {
      if (sequence === evaluationSequence.current) setIsEvaluating(false);
    }
  };

  const navigate = (page: PageId, data?: string) => {
    if (page === location.page && data === location.schemeId) return;
    setBackStack((stack) => [...stack, location]);
    setLocation({ page, schemeId: data });
  };
  const goBack = () => {
    setLocation(backStack[backStack.length - 1] ?? { page: 'schemes' });
    setBackStack((stack) => stack.slice(0, -1));
  };
  const handleUseProfile = async (draft: UserProfile) => {
    const saved = await saveProfile(draft);
    setUserProfile(saved);
    setFilter('ALL');
    navigate('results');
    await runEvaluation(saved);
  };
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <a
        href="#main"
        onClick={(event) => {
          event.preventDefault();
          mainRef.current?.focus();
        }}
        className="sr-only focus:not-sr-only focus:absolute focus:z-[60] focus:bg-white focus:p-3"
      >
        Skip to main content
      </a>
      <Navbar
        activeTab={activeTab}
        onSelectTab={(page) => {
          setBackStack([]);
          setLocation({ page });
        }}
      />
      <p className="bg-amber-50 border-b border-amber-200 p-3 text-sm text-amber-950" role="note">
        <strong>Demo build.</strong> Catalog rules and examples are not verified current requirements. Confirm
        details with the scheme authority.
      </p>
      <main
        id="main"
        ref={mainRef}
        tabIndex={-1}
        aria-label={PAGE_TITLES[activeTab]}
        className="flex-1 max-w-6xl w-full min-w-0 mx-auto py-4"
      >
        {backStack.length > 0 && !['scheme-details', 'evidence'].includes(activeTab) && (
          <div className="px-4 sm:px-6">
            <button className="btn-secondary" onClick={goBack}>
              <ArrowLeft aria-hidden="true" size={16} /> Back
            </button>
          </div>
        )}
        {activeTab === 'home' && <Home onNavigate={navigate} />}
        {activeTab === 'profile' &&
          (profileLoading ? (
            <LoadingState message="Loading your session details…" />
          ) : profileError ? (
            <ErrorState
              message="Your session profile could not be loaded."
              onRetry={() => setProfileAttempt((n) => n + 1)}
            />
          ) : (
            <Profile profile={userProfile} onUseDetails={handleUseProfile} />
          ))}
        {(hasVisitedSchemes || activeTab === 'schemes') && (
          <div hidden={activeTab !== 'schemes'}>
            <Schemes onNavigate={navigate} />
          </div>
        )}
        {activeTab === 'scheme-details' && (
          <SchemeDetails
            key={location.schemeId}
            schemeId={location.schemeId || ''}
            onNavigate={navigate}
            onBack={goBack}
          />
        )}
        <div hidden={activeTab !== 'assistant'}>
          <Assistant onNavigate={navigate} userProfile={userProfile} />
        </div>
        <div hidden={activeTab !== 'documents'}>
          <Documents />
        </div>
        <div hidden={activeTab !== 'results'}>
          <Results
            userProfile={userProfile}
            results={evaluationResults}
            evaluated={evaluated}
            isLoading={isEvaluating}
            error={evaluationError}
            filter={filter}
            onFilter={setFilter}
            onReEvaluate={() => runEvaluation()}
            onNavigate={navigate}
          />
        </div>
        {activeTab === 'evidence' && (
          <Evidence key={location.schemeId} schemeId={location.schemeId || ''} onBack={goBack} />
        )}
      </main>
      <footer className="mt-6 border-t border-slate-200 bg-white py-6 px-4 text-sm text-slate-700">
        SchemeSaathi · Confirm current requirements with the official scheme authority before applying.
      </footer>
    </div>
  );
};
export default App;
