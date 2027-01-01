import { useState } from 'react';
import { ArrowRight, ClipboardList, FolderOpen, MessageSquare, ListChecks, Eye, EyeOff } from 'lucide-react';
import type { Go } from '../components/Navbar';
import { Language } from '../components/Navbar';
import { FAQ } from './Home';
import type { PageId, UserProfile, AssistantLanguage, SchemeEligibilityResult } from '../types';
export const titles = {
  overview: 'Overview',
  settings: 'Settings',
  help: 'Help and privacy',
  signin: 'Sign in',
  signup: 'Create an account',
  verify: 'Verify your email',
  forgot: 'Forgot password',
  reset: 'Reset password',
  welcome: 'Get started',
};
export type Theme = 'system' | 'light' | 'dark';
type Props = {
  page: PageId;
  go: Go;
  profile: UserProfile;
  results: SchemeEligibilityResult[];
  evaluated: boolean;
  language: AssistantLanguage;
  change: (l: AssistantLanguage) => void;
  theme: Theme;
  setTheme: (t: Theme) => void;
  motion: boolean;
  setMotion: (v: boolean) => void;
  unavailable: boolean;
  documentStatus: string;
};
export default function Workspace({
  page,
  go,
  profile,
  results,
  evaluated,
  language,
  change,
  theme,
  setTheme,
  motion,
  setMotion,
  unavailable,
  documentStatus,
}: Props) {
  const [reveal, setReveal] = useState(false);
  const count = [
    'state',
    'district',
    'age',
    'education',
    'course',
    'annual_income',
    'student_status',
    'category',
  ].filter((k) => profile[k] != null && profile[k] !== '').length;
  const title = titles[page as keyof typeof titles];
  if (!title) return null;
  const status = unavailable ? 'Profile details unavailable' : count + ' of 8 optional details saved';
  return (
    <div className="workspace max-w-4xl mx-auto px-4 sm:px-6 py-8">
      {page === 'overview' ? (
        <>
          <h1>Your overview</h1>
          <p>Guest workspace · {status}</p>
          <section className="overview-banner">
            <div>
              <h2>{count ? 'Review your possible matches' : 'Start with your details'}</h2>
              <p>Compare scheme requirements with the answers you choose to share.</p>
              <button className="btn-secondary" onClick={() => go(count ? 'results' : 'profile')}>
                {count ? 'View results' : 'Add details'} <ArrowRight size={17} />
              </button>
            </div>
            <img src="/fields.webp" alt="" />
          </section>
          <h2>Pick up where you left off</h2>
          {[
            [ClipboardList, 'My details', status, 'profile'],
            [
              ListChecks,
              'Results',
              evaluated ? results.length + ' schemes compared' : 'No completed comparison yet',
              'results',
            ],
            [FolderOpen, 'Documents', documentStatus, 'documents'],
            [MessageSquare, 'Ask', 'Explore requirements and supporting sources', 'assistant'],
          ].map(([I, label, info, route]) => {
            const Icon = I as typeof ClipboardList;
            return (
              <button className="feature-row" key={String(label)} onClick={() => go(route as PageId)}>
                <Icon />
                <span>
                  {String(label)}
                  <small>{String(info)}</small>
                </span>
                <ArrowRight />
              </button>
            );
          })}
        </>
      ) : page === 'settings' ? (
        <>
          <h1>Settings</h1>
          <p>Appearance preferences apply to this browser. Your session details stay separate.</p>
          <section className="settings-panel">
            <h2>Appearance</h2>
            <label>
              Color theme
              <select
                className="select-field"
                value={theme}
                onChange={(e) => setTheme(e.target.value as Theme)}
              >
                <option value="system">System</option>
                <option value="light">Light</option>
                <option value="dark">Dark</option>
              </select>
            </label>
            <label>
              <input type="checkbox" checked={motion} onChange={(e) => setMotion(e.target.checked)} /> Reduce
              motion even when system animations are on
            </label>
            <h2>Assistant language</h2>
            <Language language={language} change={change} />
            <p>This changes requested answers. The interface stays in English.</p>
            <h2>Guest session</h2>
            <p>
              Your browser cookie links to a server-side guest profile. Clearing it ends access and does not
              delete stored records.
            </p>
            <button className="text-link" onClick={() => go('help')}>
              Privacy and help <ArrowRight size={16} />
            </button>
          </section>
        </>
      ) : page === 'help' ? (
        <>
          <h1>Help and privacy</h1>
          <p>
            SchemeSaathi is an independent prototype. Always confirm requirements with the scheme authority.
          </p>
          <FAQ />
          <h2>Using a shared device</h2>
          <p>
            Use synthetic documents and avoid personal identifiers in questions. A guest profile can be
            reopened by anyone using the same browser session. This prototype has no account recovery or
            document deletion controls.
          </p>
          <button className="btn-primary" onClick={() => go('assistant')}>
            Ask about a scheme
          </button>
        </>
      ) : page === 'welcome' ? (
        <>
          <h1>Start as a guest</h1>
          <p>
            Browse first or answer a few optional questions for a closer comparison. Your choices are sent to
            the server when you save your profile.
          </p>
          <section className="settings-panel">
            <h2>Which language should the assistant use?</h2>
            <Language language={language} change={change} />
            <p>You can change this later. The menus are in English.</p>
            <div className="actions">
              <button className="btn-primary" onClick={() => go('overview')}>
                Open workspace <ArrowRight size={17} />
              </button>
              <button className="btn-secondary" onClick={() => go('schemes')}>
                Browse schemes
              </button>
            </div>
            <button className="text-link" onClick={() => go('signup')}>
              Preview account creation
            </button>
          </section>
        </>
      ) : (
        <section className="auth">
          <div>
            <h1>{title}</h1>
            <p role="note">
              Account preview only. Guest access is available now. No credentials are accepted or emails sent.
            </p>
            {page === 'verify' ? (
              <p>A verification link would be sent to your email address once account access is enabled.</p>
            ) : (
              <>
                {page !== 'reset' && (
                  <label>
                    Email address
                    <input disabled type="email" className="input-field" placeholder="name@example.org" />
                  </label>
                )}
                {page !== 'forgot' && (
                  <label>
                    {page === 'reset' ? 'New password' : 'Password'}
                    <span className="pair">
                      <input
                        type={reveal ? 'text' : 'password'}
                        className="input-field"
                        disabled
                        value="ExampleOnly"
                        readOnly
                      />
                      <button
                        className="icon"
                        aria-label={reveal ? 'Hide sample password' : 'Show sample password'}
                        onClick={() => setReveal(!reveal)}
                      >
                        {reveal ? <EyeOff /> : <Eye />}
                      </button>
                    </span>
                  </label>
                )}
              </>
            )}
            <div className="actions">
              {page === 'signin' && (
                <>
                  <button className="text-link" onClick={() => go('forgot')}>
                    Forgot password?
                  </button>
                  <button className="text-link" onClick={() => go('signup')}>
                    Sign up
                  </button>
                </>
              )}
              {page === 'signup' && (
                <button className="text-link" onClick={() => go('verify')}>
                  Preview verification
                </button>
              )}
              {page === 'forgot' && (
                <button className="text-link" onClick={() => go('reset')}>
                  Preview password reset
                </button>
              )}
              {page !== 'signin' && (
                <button className="text-link" onClick={() => go('signin')}>
                  Sign in
                </button>
              )}
            </div>
            <button className="btn-primary" onClick={() => go('overview')}>
              Continue as guest <ArrowRight size={17} />
            </button>
          </div>
          <img src="/fields.webp" alt="" />
        </section>
      )}
    </div>
  );
}
