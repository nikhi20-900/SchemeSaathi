import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Search,
  ArrowUpRight,
  GraduationCap,
  Sprout,
  House,
  HeartPulse,
  BriefcaseBusiness,
  UsersRound,
  FileSearch,
  MessagesSquare,
  ChevronDown,
  BookOpenCheck,
} from 'lucide-react';
import * as Accordion from '@radix-ui/react-accordion';
import type { Go } from '../components/Navbar';
import type { Scheme } from '../types';
import { fetchSchemes } from '../services/api';
export const topics = [
  { label: 'Education', icon: GraduationCap, match: /scholar|educat|student|school|college/i },
  { label: 'Agriculture', icon: Sprout, match: /agricult|farm|crop|kisan|millet/i },
  { label: 'Housing', icon: House, match: /hous|home loan|awas|pmay/i },
  { label: 'Healthcare', icon: HeartPulse, match: /health|medical|hospital|ayushman/i },
  { label: 'Employment', icon: BriefcaseBusiness, match: /work|skill|employ|training|pmkvy|entrepreneur/i },
  { label: 'Social welfare', icon: UsersRound, match: /pension|disabil|welfare|women|widow|senior citizen/i },
];
export type Filter = { query: string; topic: string };
const faq = [
  [
    'How do I check which schemes may fit?',
    'Open My details, fill in the answers you know and review them before saving. Each result separates matched requirements from missing information and unmet criteria.',
  ],
  [
    'Do I need an account?',
    'You can use the guide as a guest. Your saved details are associated with an anonymous browser session. Clearing its cookies or letting the session expire ends access.',
  ],
  [
    'What happens to a document I upload?',
    'The server stores the file and compares extracted text with your saved details. Use non-sensitive test documents only. A match does not establish authenticity.',
  ],
  [
    'Where do I apply?',
    'Open a scheme and review its sources. Follow the issuing authority’s instructions to apply and confirm current requirements. SchemeSaathi cannot submit an application or guarantee approval.',
  ],
];
export function FAQ() {
  return (
    <Accordion.Root type="single" collapsible className="faq">
      {faq.map(([q, a]) => (
        <Accordion.Item key={q} value={q}>
          <Accordion.Header>
            <Accordion.Trigger>
              {q}
              <ChevronDown size={18} />
            </Accordion.Trigger>
          </Accordion.Header>
          <Accordion.Content>{a}</Accordion.Content>
        </Accordion.Item>
      ))}
    </Accordion.Root>
  );
}
export default function Home({ onNavigate: go, browse }: { onNavigate: Go; browse: (f: Filter) => void }) {
  const [q, setQ] = useState(''),
    [items, setItems] = useState<Scheme[]>([]),
    [error, setError] = useState(false),
    [loading, setLoading] = useState(true),
    [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(false);
    fetchSchemes()
      .then((r) => {
        if (active) setItems(r.schemes);
      })
      .catch(() => {
        if (active) setError(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [retry]);
  return (
    <div className="landing">
      <section className="hero">
        <div className="hero-copy">
          <h1>
            Find government
            <br />
            schemes <em>for you.</em>
          </h1>
          <p>
            Explore benefits across India, check what you may qualify for and see which documents you need.
          </p>
          <form
            className="finder"
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              browse({ query: q.trim(), topic: '' });
            }}
          >
            <Search size={21} />
            <input
              aria-label="Search government schemes"
              placeholder="Try “scholarship” or “housing”"
              list="ideas"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            <datalist id="ideas">
              {items.map((s) => (
                <option key={s.id} value={s.name} />
              ))}
            </datalist>
            <button className="btn-primary" aria-label="Search schemes">
              <span>Search</span>
              <ArrowRight size={18} />
            </button>
          </form>
          <button className="check-link" onClick={() => go('profile')}>
            <BookOpenCheck size={19} /> Check possible eligibility <ArrowRight size={17} />
          </button>
        </div>
        <img src="/fields.webp" alt="" fetchPriority="high" width="1200" height="800" />
      </section>
      <section className="topics">
        <div className="pair">
          <h2>Browse by category</h2>
          <button className="text-link" onClick={() => browse({ query: '', topic: '' })}>
            All schemes <ArrowUpRight size={17} />
          </button>
        </div>
        <div className="topic-list">
          {topics.map(({ label, icon: Icon }) => (
            <button key={label} onClick={() => browse({ query: '', topic: label })}>
              <Icon size={33} strokeWidth={1.55} />
              {label}
            </button>
          ))}
        </div>
      </section>
      <section className="two-col">
        <div>
          <h2>From the catalog</h2>
          <p>Demo catalog · Confirm the latest requirements with the issuing authority.</p>
        </div>
        <div>
          {loading ? (
            <p role="status">Loading schemes…</p>
          ) : error ? (
            <p role="alert">
              The catalog is unavailable.{' '}
              <button className="text-link" onClick={() => setRetry((x) => x + 1)}>
                Retry
              </button>
            </p>
          ) : !items.length ? (
            <p>No schemes are listed yet.</p>
          ) : (
            items.slice(0, 3).map((s) => (
              <button key={s.id} className="feature-row" onClick={() => go('scheme-details', s.id)}>
                <span>
                  <small>{s.state}</small>
                  {s.name}
                </span>
                <ArrowUpRight />
              </button>
            ))
          )}
        </div>
      </section>
      <section className="tools">
        <button onClick={() => go('documents')}>
          <FileSearch />
          <strong>Review a document</strong>Compare extracted text with your saved details.
          <ArrowRight />
        </button>
        <button onClick={() => go('assistant')}>
          <MessagesSquare />
          <strong>Ask about schemes</strong>Get guidance in English, Hindi or Kannada.
          <ArrowRight />
        </button>
      </section>
      <section className="two-col">
        <div>
          <h2>How it works</h2>
          <p>
            SchemeSaathi is an independent guide to government schemes. Decisions rest with the scheme
            authority.
          </p>
        </div>
        <FAQ />
      </section>
    </div>
  );
}
