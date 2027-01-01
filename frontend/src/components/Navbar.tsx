import { useEffect, useState, useRef } from 'react';
import {
  BookOpen,
  Compass,
  UserRound,
  Files,
  MessagesSquare,
  LayoutDashboard,
  ListChecks,
  Settings,
  CircleHelp,
  Menu,
  X,
  Search,
  PanelLeft,
  ArrowUpRight,
  ArrowRight,
  Languages,
  ChevronDown,
  LucideIcon,
} from 'lucide-react';
import * as Dialog from '@radix-ui/react-dialog';
import { Command } from 'cmdk';
import { fetchSchemes } from '../services/api';
import type { PageId, Scheme, AssistantLanguage } from '../types';
export type Go = (p: PageId, id?: string) => void;
const links: [PageId, string, LucideIcon][] = [
  ['overview', 'Overview', LayoutDashboard],
  ['schemes', 'Find schemes', Compass],
  ['profile', 'My details', UserRound],
  ['results', 'Results', ListChecks],
  ['documents', 'Documents', Files],
  ['assistant', 'Ask', MessagesSquare],
  ['settings', 'Settings', Settings],
  ['help', 'Help', CircleHelp],
];
export function Brand({ go }: { go: Go }) {
  return (
    <button className="brand" aria-label="SchemeSaathi home" onClick={() => go('home')}>
      <BookOpen size={31} strokeWidth={2.2} />
      <span>SchemeSaathi</span>
    </button>
  );
}
export function Language({
  language,
  change,
}: {
  language: AssistantLanguage;
  change: (l: AssistantLanguage) => void;
}) {
  return (
    <label className="language" title="Assistant answer language">
      <Languages size={18} />
      <select
        aria-label="Preferred assistant language"
        value={language}
        onChange={(e) => change(e.target.value as AssistantLanguage)}
      >
        <option value="en">English</option>
        <option value="hi" lang="hi">
          हिन्दी
        </option>
        <option value="kn" lang="kn">
          ಕನ್ನಡ
        </option>
      </select>
      <ChevronDown size={14} />
    </label>
  );
}
export function Navbar({
  activeTab,
  onSelectTab: go,
  language,
  change,
  collapsed,
  toggle,
  title,
}: {
  activeTab: PageId;
  onSelectTab: Go;
  language: AssistantLanguage;
  change: (l: AssistantLanguage) => void;
  collapsed: boolean;
  toggle: () => void;
  title: string;
}) {
  const [drawer, setDrawer] = useState(false),
    [search, setSearch] = useState(false);
  const [items, setItems] = useState<Scheme[]>([]),
    [phase, setPhase] = useState(''),
    [retry, setRetry] = useState(0);
  const returnTo = useRef<HTMLElement | null>(null);
  const focusMain = useRef(false);
  const home = activeTab === 'home';
  const choose: Go = (page, id) => {
    focusMain.current = (drawer || search) && (page !== activeTab || !!id);
    setDrawer(false);
    setSearch(false);
    go(page, id);
  };
  useEffect(() => {
    setDrawer(false);
    setSearch(false);
  }, [activeTab]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (!search && document.activeElement instanceof HTMLElement) {
          returnTo.current = drawer ? document.querySelector('.menu-trigger') : document.activeElement;
        }
        setDrawer(false);
        setSearch(!search);
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [drawer, search]);
  useEffect(() => {
    if (!search) return;
    let active = true;
    setItems([]);
    setPhase('Loading schemes…');
    fetchSchemes()
      .then((r) => {
        if (active) {
          setItems(r.schemes);
          setPhase('');
        }
      })
      .catch(() => {
        if (active) {
          setItems([]);
          setPhase('Catalog unavailable');
        }
      });
    return () => {
      active = false;
    };
  }, [search, retry]);
  const closeFocus = (event: Event) => {
    if (focusMain.current) {
      event.preventDefault();
      document.getElementById('main')?.focus({ preventScroll: true });
      focusMain.current = false;
    }
  };
  const nav = (publicNav = false) => (
    <nav aria-label="Main navigation">
      {links
        .filter(([p]) => !publicNav || ['schemes', 'profile', 'documents', 'assistant'].includes(p))
        .map(([p, name, Icon]) => (
          <button
            key={p}
            aria-label={name}
            title={name}
            aria-current={
              p === activeTab || (p === 'schemes' && ['scheme-details', 'evidence'].includes(activeTab))
                ? 'page'
                : undefined
            }
            onClick={() => choose(p)}
          >
            <Icon size={19} />
            <span>{name}</span>
          </button>
        ))}
    </nav>
  );
  return (
    <>
      {!home && (
        <aside className="rail">
          <Brand go={choose} />
          {nav()}
          <button
            className="guest"
            title="Guest session settings"
            aria-label="Guest session settings"
            onClick={() => choose('settings')}
          >
            <UserRound size={20} />
            <span>Guest session</span>
          </button>
        </aside>
      )}
      <header className={home ? 'public-head' : 'app-head'}>
        <div className="head-inner">
          {home ? (
            <>
              <Brand go={choose} />
              {nav(true)}
            </>
          ) : (
            <>
              <button
                className="icon rail-switch"
                aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                aria-expanded={!collapsed}
                onClick={toggle}
              >
                <PanelLeft size={19} />
              </button>
              <div className="crumb">
                <button onClick={() => choose('overview')}>Workspace</button> / <strong>{title}</strong>
              </div>
              <div className="mobile-brand">
                <Brand go={choose} />
              </div>
            </>
          )}
          <div className="head-actions">
            {!home && (
              <button
                aria-label="Search pages and schemes"
                className="shortcut"
                onClick={(e) => {
                  returnTo.current = e.currentTarget;
                  setSearch(true);
                }}
              >
                <Search size={17} />
                <span>Search</span>
                <kbd>⌘ K</kbd>
              </button>
            )}
            <Language language={language} change={change} />
            {home && (
              <>
                <button className="sign-link" onClick={() => choose('signin')}>
                  Sign in
                </button>
                <button className="btn-primary get-started" onClick={() => choose('welcome')}>
                  Get started <ArrowUpRight size={16} />
                </button>
              </>
            )}
            <Dialog.Root open={drawer} onOpenChange={setDrawer}>
              <Dialog.Trigger className="icon menu-trigger" aria-label="Open navigation menu">
                <Menu />
              </Dialog.Trigger>
              <Dialog.Portal>
                <Dialog.Overlay className="veil" />
                <Dialog.Content className="drawer" aria-describedby={undefined} onCloseAutoFocus={closeFocus}>
                  <div className="pair">
                    <Dialog.Title>Menu</Dialog.Title>
                    <Dialog.Close className="icon" aria-label="Close navigation menu">
                      <X />
                    </Dialog.Close>
                  </div>
                  {nav()}
                  <Language language={language} change={change} />
                  <button className="btn-secondary" onClick={() => choose('signin')}>
                    Sign in
                  </button>
                  <button className="btn-primary" onClick={() => choose('welcome')}>
                    Get started <ArrowRight size={16} />
                  </button>
                </Dialog.Content>
              </Dialog.Portal>
            </Dialog.Root>
          </div>
        </div>
      </header>
      <Dialog.Root open={search} onOpenChange={setSearch}>
        <Dialog.Portal>
          <Dialog.Overlay className="veil" />
          <Dialog.Content
            className="palette"
            aria-describedby={undefined}
            onCloseAutoFocus={(event) => {
              if (focusMain.current) closeFocus(event);
              else if (returnTo.current?.isConnected) {
                event.preventDefault();
                returnTo.current.focus();
              }
              returnTo.current = null;
            }}
          >
            <Dialog.Title className="sr-only">Search pages and schemes</Dialog.Title>
            <Command label="Page or scheme">
              <div className="pair">
                <Search size={19} />
                <Command.Input
                  placeholder="Search pages and schemes…"
                  aria-label="Search pages and schemes"
                />
                <Dialog.Close aria-label="Close search" className="icon">
                  <X size={18} />
                </Dialog.Close>
              </div>
              <Command.List>
                <Command.Empty>No matches found.</Command.Empty>
                <Command.Group heading="Pages">
                  {links.map(([p, name, Icon]) => (
                    <Command.Item key={p} value={name} onSelect={() => choose(p)}>
                      <Icon size={17} />
                      {name}
                    </Command.Item>
                  ))}
                </Command.Group>
                <Command.Group heading="Schemes">
                  {items.map((s) => (
                    <Command.Item
                      key={s.id}
                      value={s.name + ' ' + s.id}
                      onSelect={() => choose('scheme-details', s.id)}
                    >
                      {s.name}
                    </Command.Item>
                  ))}
                </Command.Group>
              </Command.List>
              {phase && (
                <p role="status">
                  {phase}{' '}
                  {phase === 'Catalog unavailable' && (
                    <button onClick={() => setRetry((x) => x + 1)}>Retry</button>
                  )}
                </p>
              )}
            </Command>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
