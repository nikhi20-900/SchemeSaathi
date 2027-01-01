import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Navbar } from './components/Navbar';
import { LoadingState, ErrorState } from './components/LoadingState';
import Home, { type Filter } from './pages/Home';
import Workspace, { titles, type Theme } from './pages/Workspace';
import type { AssistantLanguage } from './types';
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

function usePreference<T extends string>(key: string, allowed: readonly T[], fallback: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const v = localStorage.getItem(key) as T;
      return allowed.includes(v) ? v : fallback;
    } catch {
      return fallback;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(key, value);
    } catch {
      /* Session-only preference */
    }
  }, [key, value]);
  return [value, setValue] as const;
}

function hasSavedProfileDetails(profile: UserProfile): boolean {
  return Object.entries(profile).some(
    ([key, value]) => key !== 'id' && value !== null && value !== undefined && value !== '',
  );
}

const PAGE_TITLES: Record<string, string> = {
  ...titles,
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
  const [hasVisitedSchemes, setHasVisitedSchemes] = useState(
    () => parseHashLocation(window.location.hash).page === 'schemes',
  );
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
  const [theme, setTheme] = usePreference<Theme>('ss-theme', ['light', 'dark', 'system'], 'system');
  const [rail, setRail] = usePreference('ss-sidebar', ['open', 'closed'] as const, 'open');
  const [motion, setMotion] = usePreference('ss-motion', ['system', 'reduce'] as const, 'system');
  const [language, change] = usePreference<AssistantLanguage>('ss-language', ['en', 'hi', 'kn'], 'en');
  const [filterRequest, setFilterRequest] = useState<Filter>({ query: '', topic: '' });
  const [docStatus, setDocStatus] = useState('No current review');
  useEffect(() => {
    setDocStatus('No current review');
  }, [documentRevision]);
  // Apply display preferences before paint so the surface and text agree.
  useLayoutEffect(() => {
    const query = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      document.documentElement.dataset.theme =
        theme === 'system' ? (query.matches ? 'dark' : 'light') : theme;
    };
    apply();
    query.addEventListener('change', apply);
    return () => query.removeEventListener('change', apply);
  }, [theme]);
  useLayoutEffect(() => {
    document.documentElement.dataset.motion = motion;
  }, [motion]);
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
      if (nextLoc.page !== locationRef.current.page || nextLoc.schemeId !== locationRef.current.schemeId) {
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

  useEffect(
    () =>
      subscribeSessionInvalidation(() => {
        ++sessionSequence.current;
        ++evaluationSequence.current;
        setSessionRevision((n) => n + 1);
        setDocumentRevision((n) => n + 1);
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
      }),
    [],
  );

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
      setDocumentRevision((n) => n + 1);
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
    <div
      className={`portal ${activeTab === 'home' ? 'public' : 'inside'} ${rail === 'closed' ? 'compact' : ''}`}
      data-page={activeTab}
    >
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
        title={PAGE_TITLES[activeTab]}
        language={language}
        change={change}
        collapsed={rail === 'closed'}
        toggle={() => setRail(rail === 'open' ? 'closed' : 'open')}
        onSelectTab={(page, id) => {
          if (id) {
            navigate(page, id);
            return;
          }
          ++navigationSequence.current;
          if (page === location.page && !location.schemeId) return;
          window.history.pushState({ depth: 0, backStack: [] }, '', locationToHash({ page }));
          setBackStack([]);
          setLocation({ page });
        }}
      />
      <main id="main" ref={mainRef} tabIndex={-1} aria-label={PAGE_TITLES[activeTab]} className="page-body">
        <div role="status" aria-atomic="true">
          {sessionNotice && (
            <p className="mx-4 my-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
              Your session changed. Previous in-memory results and document reviews have been cleared. Review
              your saved details before checking again.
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
        {activeTab === 'home' && (
          <Home
            onNavigate={navigate}
            browse={(f) => {
              setFilterRequest(f);
              navigate('schemes');
            }}
          />
        )}
        {activeTab in titles && (
          <Workspace
            key={activeTab}
            page={activeTab}
            go={navigate}
            profile={userProfile}
            evaluated={evaluated}
            results={evaluationResults}
            language={language}
            change={change}
            theme={theme}
            setTheme={setTheme}
            motion={motion === 'reduce'}
            setMotion={(v) => setMotion(v ? 'reduce' : 'system')}
            unavailable={profileError || profileLoading}
            documentStatus={docStatus}
          />
        )}
        {['schemes', 'results', 'evidence', 'scheme-details'].includes(activeTab) && (
          <p role="note" className="catalog-note">
            Demo catalog · Confirm current requirements with the scheme authority.
          </p>
        )}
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
            <Schemes onNavigate={navigate} request={filterRequest} />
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
          <Assistant
            language={language}
            setLanguage={change}
            key={sessionRevision}
            onNavigate={navigate}
            userProfile={userProfile}
          />
        </div>
        <div hidden={activeTab !== 'documents'}>
          <Documents onStatus={setDocStatus} revision={documentRevision} profileSaving={profileSaving} />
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
      <footer className="site-foot">
        <span>SchemeSaathi · Independent scheme guide</span>
        <button onClick={() => navigate('help')}>Help and privacy</button>
        <button onClick={() => navigate('settings')}>Settings</button>
      </footer>
    </div>
  );
};
export default App;
