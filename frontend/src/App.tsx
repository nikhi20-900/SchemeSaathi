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
import { checkEligibility, fetchProfile, saveProfile, subscribeSessionInvalidation } from './services/api';
import { locationToHash, parseHashLocation, type AppLocation } from './utils/routing';
import type { PageId, UserProfile, SchemeEligibilityResult } from './types';

function hasSavedProfileDetails(profile: UserProfile): boolean {
  return Object.entries(profile).some(
    ([key, value]) => key !== 'id' && value !== null && value !== undefined && value !== '',
  );
}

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
  const [location, setLocation] = useState<AppLocation>(() => parseHashLocation(window.location.hash));
  const [hasVisitedSchemes, setHasVisitedSchemes] = useState(() => parseHashLocation(window.location.hash).page === 'schemes');
  const [backStack, setBackStack] = useState<AppLocation[]>([]);
  const [userProfile, setUserProfile] = useState<UserProfile>({});
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileError, setProfileError] = useState(false);
  const [profileAttempt, setProfileAttempt] = useState(0);
  const [profileSaving, setProfileSaving] = useState(false);
  const [documentRevision, setDocumentRevision] = useState(0);
  const [sessionRevision, setSessionRevision] = useState(0);
  const [sessionNotice, setSessionNotice] = useState(false);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [evaluated, setEvaluated] = useState(false);
  const [evaluationError, setEvaluationError] = useState<string | null>(null);
  const [evaluationResults, setEvaluationResults] = useState<SchemeEligibilityResult[]>([]);
  const [filter, setFilter] = useState<ResultsFilter>('ALL');
  const mainRef = useRef<HTMLElement>(null);
  const previousLocation = useRef(location);
  const locationRef = useRef(location);
  const evaluationSequence = useRef(0);
  const navigationSequence = useRef(0);
  const profileSavePending = useRef(false);
  const sessionSequence = useRef(0);
  const activeTab = location.page;
  locationRef.current = location;

  useEffect(() => {
    const initial = parseHashLocation(window.location.hash);
    if (!window.history.state || typeof window.history.state.depth !== 'number') {
      window.history.replaceState(
        { depth: 0, backStack: [] },
        '',
        window.location.hash ? locationToHash(initial) : '#/',
      );
    }

    const handlePopState = (event: PopStateEvent) => {
      ++navigationSequence.current;
      const nextLoc = parseHashLocation(window.location.hash);
      const nextStack = Array.isArray(event.state?.backStack) ? event.state.backStack : [];
      setBackStack(nextStack);
      setLocation(nextLoc);
    };

    const handleHashChange = () => {
      const nextLoc = parseHashLocation(window.location.hash);
      if (
        nextLoc.page !== locationRef.current.page ||
        nextLoc.schemeId !== locationRef.current.schemeId
      ) {
        ++navigationSequence.current;
        setBackStack([]);
        setLocation(nextLoc);
      }
    };

    window.addEventListener('popstate', handlePopState);
    window.addEventListener('hashchange', handleHashChange);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('hashchange', handleHashChange);
    };
  }, []);

  useEffect(() => subscribeSessionInvalidation(() => {
    ++sessionSequence.current;
    ++evaluationSequence.current;
    setSessionRevision(n => n + 1);
    setDocumentRevision(n => n + 1);
    setSessionNotice(true);
    setUserProfile({});
    setEvaluated(false);
    setEvaluationResults([]);
    setEvaluationError(null);
    setIsEvaluating(false);
    setFilter('ALL');
    // Require an explicit reload/review rather than a retry loop if cookies are blocked.
    setProfileLoading(false);
    setProfileError(true);
  }), []);

  useEffect(() => {
    let active = true;
    const session = sessionSequence.current;
    setProfileLoading(true);
    setProfileError(false);
    fetchProfile()
      .then((profile) => {
        if (active && session === sessionSequence.current) setUserProfile(profile);
      })
      .catch(() => {
        if (active && session === sessionSequence.current) setProfileError(true);
      })
      .finally(() => {
        if (active && session === sessionSequence.current) setProfileLoading(false);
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

  useEffect(() => {
    if (
      activeTab === 'results' &&
      !profileLoading &&
      !profileError &&
      !evaluated &&
      !isEvaluating &&
      !evaluationError &&
      hasSavedProfileDetails(userProfile)
    ) {
      void runEvaluation(userProfile);
    }
  }, [activeTab, profileLoading, profileError, evaluated, isEvaluating, evaluationError, userProfile]);

  const navigate = (page: PageId, data?: string) => {
    if (page === location.page && data === location.schemeId) return;
    ++navigationSequence.current;
    const nextLoc: AppLocation = { page, schemeId: data };
    const nextStack = [...backStack, location];
    const nextDepth = (typeof window.history.state?.depth === 'number' ? window.history.state.depth : 0) + 1;
    window.history.pushState({ depth: nextDepth, backStack: nextStack }, '', locationToHash(nextLoc));
    setBackStack(nextStack);
    setLocation(nextLoc);
  };
  const goBack = () => {
    ++navigationSequence.current;
    if (backStack.length > 0 && (window.history.state?.depth ?? 0) > 0) {
      window.history.back();
      return;
    }
    const fallback: AppLocation =
      location.page === 'evidence' && location.schemeId
        ? { page: 'scheme-details', schemeId: location.schemeId }
        : { page: 'schemes' };
    const nextDepth = (typeof window.history.state?.depth === 'number' ? window.history.state.depth : 0) + 1;
    window.history.pushState({ depth: nextDepth, backStack: [] }, '', locationToHash(fallback));
    setBackStack([]);
    setLocation(fallback);
  };
  const handleUseProfile = async (draft: UserProfile) => {
    if (profileSavePending.current) throw new Error('A profile save is already in progress.');
    profileSavePending.current = true;
    setProfileSaving(true);
    const navigation = navigationSequence.current;
    const session = sessionSequence.current;
    try {
      const saved = await saveProfile(draft);
      if (session !== sessionSequence.current) return;
      setUserProfile(saved);
      // Do not render a comparison against details that have since been saved.
      setDocumentRevision(n => n + 1);
      setFilter('ALL');
      if (navigation === navigationSequence.current) navigate('results');
      // Results can finish in the background without stealing navigation/focus.
      void runEvaluation(saved);
    } finally {
      profileSavePending.current = false;
      setProfileSaving(false);
    }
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
          ++navigationSequence.current;
          if (page === location.page && !location.schemeId) return;
          const nextLoc: AppLocation = { page };
          const nextDepth = (typeof window.history.state?.depth === 'number' ? window.history.state.depth : 0) + 1;
          window.history.pushState({ depth: nextDepth, backStack: [] }, '', locationToHash(nextLoc));
          setBackStack([]);
          setLocation(nextLoc);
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
        <div role="status" aria-atomic="true">
          {sessionNotice && (
            <p className="mx-4 my-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
              Your session changed. Previous in-memory results and document reviews have been cleared.
              Review your saved details before checking again.
            </p>
          )}
        </div>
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
            <Profile profile={userProfile} saving={profileSaving} onUseDetails={handleUseProfile} />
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
            onCheckMatches={() => {
              navigate('results');
              if (!profileLoading && !profileError && !isEvaluating && hasSavedProfileDetails(userProfile)) {
                void runEvaluation(userProfile);
              }
            }}
            onBack={goBack}
          />
        )}
        <div hidden={activeTab !== 'assistant'}>
          <Assistant key={sessionRevision} onNavigate={navigate} userProfile={userProfile} />
        </div>
        <div hidden={activeTab !== 'documents'}>
          <Documents revision={documentRevision} profileSaving={profileSaving} />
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
