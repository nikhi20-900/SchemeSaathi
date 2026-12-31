import React, { useEffect, useRef, useState } from 'react';
import { EvidenceCard } from '../components/EvidenceCard';
import { queryAssistant } from '../services/api';
import type {
  AssistantLanguage,
  AssistantOptions,
  ConversationTurn,
  EvidenceSource,
  PageId,
  UserProfile,
} from '../types';

interface Props {
  language: AssistantLanguage;
  setLanguage: (l: AssistantLanguage) => void;
  onNavigate: (page: PageId, data?: string) => void;
  userProfile: UserProfile;
}
interface Message extends ConversationTurn {
  id: number;
  language?: AssistantLanguage;
  sources?: EvidenceSource[];
  disclaimer?: string;
  fallback?: boolean;
  responseMode?: 'generated' | 'retrieved_fallback' | 'unknown';
  requestedLanguage?: AssistantLanguage;
  disclaimerLanguage?: AssistantLanguage;
}

const LANGUAGE_NAMES: Record<AssistantLanguage, string> = { en: 'English', hi: 'Hindi', kn: 'Kannada' };

const SAMPLE_QUESTIONS = [
  'What documents are needed for scholarships?',
  'Tell me about PMKVY.',
  'How does PMAY-G work?',
];
const DEMO_REPLIES: Record<AssistantLanguage, string> = {
  en: 'Demo example: I can explain scheme requirements, but the live assistant is unavailable. Browse the catalog and confirm requirements with the scheme authority.',
  hi: 'डेमो उदाहरण: लाइव सहायक उपलब्ध नहीं है। योजनाओं की जानकारी देखें और संबंधित विभाग से आवश्यकताओं की पुष्टि करें।',
  kn: 'ಡೆಮೋ ಉದಾಹರಣೆ: ಲೈವ್ ಸಹಾಯಕ ಲಭ್ಯವಿಲ್ಲ. ಯೋಜನೆಗಳನ್ನು ನೋಡಿ ಮತ್ತು ಸಂಬಂಧಿತ ಇಲಾಖೆಯಿಂದ ಅಗತ್ಯಗಳನ್ನು ದೃಢೀಕರಿಸಿ.',
};

const DEFAULT_STATES = ['Karnataka', 'All India'];
const DEFAULT_CATEGORIES = ['General', 'OBC', 'SC', 'ST', 'EWS', '2A', '2B', '3A', '3B'];

export default function Assistant({ onNavigate, userProfile, language, setLanguage }: Props) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [copy, setCopy] = useState<{ id: number; msg: string } | null>(null);
  const [state, setState] = useState(() => userProfile.state || '');
  const [category, setCategory] = useState(() => userProfile.category || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState<{ query: string; options: AssistantOptions } | null>(null);
  const busy = useRef(false);
  const questionRef = useRef<HTMLInputElement>(null);
  const logRef = useRef<HTMLElement>(null);
  const lastMessageRef = useRef<HTMLElement>(null);
  const stateEdited = useRef(false);
  const categoryEdited = useRef(false);
  const shouldAutoScroll = useRef(false);
  const prevMessageCount = useRef(0);
  const nextId = useRef(1);

  const stateOptions =
    userProfile.state && !DEFAULT_STATES.includes(userProfile.state)
      ? [userProfile.state, ...DEFAULT_STATES]
      : DEFAULT_STATES;
  const categoryOptions =
    userProfile.category && !DEFAULT_CATEGORIES.includes(userProfile.category)
      ? [userProfile.category, ...DEFAULT_CATEGORIES]
      : DEFAULT_CATEGORIES;

  useEffect(() => {
    if (!stateEdited.current) {
      setState(userProfile.state || '');
    }
  }, [userProfile.state]);

  useEffect(() => {
    if (!categoryEdited.current) {
      setCategory(userProfile.category || '');
    }
  }, [userProfile.category]);

  const isNearBottom = () => {
    const log = logRef.current;
    if (!log) return true;
    return log.getBoundingClientRect().bottom <= window.innerHeight + 120;
  };

  useEffect(() => {
    if (messages.length > prevMessageCount.current && shouldAutoScroll.current) {
      const target = lastMessageRef.current;
      if (target && target.offsetParent !== null) {
        const reduced =
          document.documentElement.dataset.motion === 'reduce' ||
          window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const rect = target.getBoundingClientRect();
        if (rect.bottom > window.innerHeight || rect.top < 0) {
          target.scrollIntoView({
            behavior: reduced ? 'auto' : 'smooth',
            block: rect.height > window.innerHeight * 0.7 ? 'start' : 'nearest',
          });
        }
      }
    }
    prevMessageCount.current = messages.length;
    shouldAutoScroll.current = false;
  }, [messages.length]);

  const send = async (query: string, previous?: { query: string; options: AssistantOptions }) => {
    const text = query.trim();
    if (busy.current || text.length < 2) return;
    busy.current = true;
    const options: AssistantOptions = previous?.options ?? {
      language,
      state: state || undefined,
      category: category || undefined,
      conversation_history: messages
        .filter((m) => !m.fallback)
        .slice(-12)
        .map(({ role, content }) => ({ role, content })),
    };
    // A retry button is removed during the request; move focus to a stable control.
    if (previous) questionRef.current?.focus();
    setError('');
    setRetry(null);
    setLoading(true);
    if (!previous) {
      shouldAutoScroll.current = isNearBottom();
      setMessages((old) => [...old, { id: nextId.current++, role: 'user', content: text }]);
      setInput('');
    } else {
      setMessages((old) => old.filter((m) => !m.fallback || m.id !== old[old.length - 1]?.id));
    }
    try {
      const data = await queryAssistant(text, options);
      shouldAutoScroll.current = isNearBottom();
      setMessages((old) => [
        ...old,
        {
          id: nextId.current++,
          role: 'assistant',
          content: data.response,
          responseMode:
            data.response_mode === 'generated' || data.response_mode === 'retrieved_fallback'
              ? data.response_mode
              : 'unknown',
          language:
            data.response_language &&
            Object.prototype.hasOwnProperty.call(LANGUAGE_NAMES, data.response_language)
              ? data.response_language
              : undefined,
          requestedLanguage: options.language,
          disclaimerLanguage: data.language,
          sources: (data.sources || []).map((source) => ({
            title: source.source_title || source.scheme_name,
            url: source.source_url,
            quote: source.matched_snippet || undefined,
            scheme_id: source.scheme_id,
            scheme_name: source.scheme_name,
            section_title: source.section_title || undefined,
          })),
          disclaimer: data.disclaimer,
        },
      ]);
    } catch {
      setError('The assistant service could not answer. Try the same question again.');
      setRetry({ query: text, options });
      shouldAutoScroll.current = isNearBottom();
      setMessages((old) => [
        ...old,
        {
          id: nextId.current++,
          role: 'assistant',
          content: DEMO_REPLIES[options.language],
          language: options.language,
          fallback: true,
        },
      ]);
    } finally {
      busy.current = false;
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6">
      <h1 className="text-2xl font-bold">Ask about schemes</h1>
      <p className="mt-2 text-slate-700 text-sm">
        Ask about requirements or documents. Confirm answers with the scheme authority. Do not include
        identification numbers or private document contents in your questions.
      </p>
      <div className="civic-card rounded-xl p-4 mt-5 grid grid-cols-1 sm:grid-cols-3 gap-3 min-w-0">
        <label className="text-sm font-semibold min-w-0 break-words">
          Answer language
          <select
            className="select-field mt-1"
            disabled={loading}
            value={language}
            onChange={(e) => setLanguage(e.target.value as AssistantLanguage)}
          >
            <option value="en">English</option>
            <option value="hi" lang="hi">
              हिन्दी (Hindi)
            </option>
            <option value="kn" lang="kn">
              ಕನ್ನಡ (Kannada)
            </option>
          </select>
        </label>
        <label className="text-sm font-semibold min-w-0 break-words">
          State filter
          <select
            className="select-field mt-1"
            disabled={loading}
            value={state}
            onChange={(e) => {
              stateEdited.current = true;
              setState(e.target.value);
            }}
          >
            <option value="">All states</option>
            {stateOptions.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-semibold min-w-0 break-words">
          Category preference
          <select
            className="select-field mt-1"
            disabled={loading}
            value={category}
            onChange={(e) => {
              categoryEdited.current = true;
              setCategory(e.target.value);
            }}
          >
            <option value="">Any category</option>
            {categoryOptions.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="flex flex-wrap gap-2 my-4">
        {SAMPLE_QUESTIONS.map((q) => (
          <button key={q} className="btn-secondary text-left" aria-disabled={loading} onClick={() => send(q)}>
            {q}
          </button>
        ))}
      </div>
      <section
        ref={logRef}
        role="log"
        aria-label="Conversation"
        aria-live="polite"
        aria-relevant="additions text"
        className="civic-card rounded-xl p-4 space-y-4 min-h-32"
      >
        {messages.length === 0 && (
          <p className="text-sm text-slate-600">
            Start a conversation using one of the questions above or write your own.
          </p>
        )}
        {messages.map((message, index) => (
          <article
            key={message.id}
            ref={index === messages.length - 1 ? lastMessageRef : undefined}
            className={`rounded-lg p-4 break-words ${message.role === 'user' ? 'bg-blue-50 ml-auto max-w-[95%] sm:max-w-[85%]' : 'bg-slate-50'}`}
          >
            <h2 className="font-semibold text-sm mb-2">
              {message.role === 'user'
                ? 'You'
                : message.fallback
                  ? 'Demo example — not a live answer'
                  : message.responseMode === 'retrieved_fallback'
                    ? 'Retrieved source summary — AI unavailable'
                    : message.responseMode === 'generated'
                      ? 'Assistant'
                      : 'Answer — generation mode unconfirmed'}
            </h2>
            {message.responseMode === 'retrieved_fallback' && (
              <p className="text-sm text-amber-900 mb-2">
                This is a template summary of retrieved information, not a generated AI answer.
              </p>
            )}
            {message.requestedLanguage &&
              message.language &&
              message.requestedLanguage !== message.language && (
                <p className="text-sm text-amber-900 mb-2">
                  Requested {LANGUAGE_NAMES[message.requestedLanguage]}; answer{' '}
                  {message.responseMode === 'generated' ? 'appears to be' : 'is'} in{' '}
                  {LANGUAGE_NAMES[message.language]}.
                </p>
              )}
            {message.responseMode === 'unknown' && (
              <p className="text-sm text-amber-900 mb-2">
                The server did not identify how this answer was produced. Confirm its information with the
                scheme authority.
              </p>
            )}
            {message.role === 'assistant' && !message.language && (
              <p className="text-sm text-slate-700 mb-2">Answer language could not be confirmed.</p>
            )}
            <p lang={message.language} className="whitespace-pre-wrap">
              {message.content}
            </p>
            {message.role === 'assistant' && (
              <div className="actions">
                <button
                  className="text-link"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(message.content);
                      setCopy({ id: message.id, msg: 'Copied' });
                    } catch {
                      setCopy({ id: message.id, msg: 'Select the text to copy it manually.' });
                    }
                  }}
                >
                  Copy answer
                </button>
                <span role="status">{copy?.id === message.id ? copy.msg : ''}</span>
              </div>
            )}
            {message.disclaimer && (
              <p lang={message.disclaimerLanguage} className="mt-3 text-sm text-slate-700">
                {message.disclaimer}
              </p>
            )}
            {message.role === 'assistant' &&
              !message.fallback &&
              (message.sources?.length ? (
                <details open className="mt-3 space-y-2">
                  <summary className="cursor-pointer font-semibold text-sm">
                    Sources returned by the assistant
                  </summary>
                  {message.sources.map((source, i) => (
                    <div key={i}>
                      <EvidenceCard evidence={source} />
                      {source.scheme_id && (
                        <button
                          className="btn-secondary mt-1"
                          onClick={() => onNavigate('scheme-details', source.scheme_id)}
                        >
                          View {source.scheme_name || 'scheme'} details
                        </button>
                      )}
                    </div>
                  ))}
                </details>
              ) : (
                <p className="text-sm text-amber-900 mt-3">
                  No sources were returned. Do not rely on this answer without independent confirmation.
                </p>
              ))}
            {message.fallback && (
              <button className="btn-secondary mt-2" onClick={() => onNavigate('schemes')}>
                Browse schemes
              </button>
            )}
          </article>
        ))}
      </section>
      <p role="status" className="text-sm mt-2">
        {loading ? 'Waiting for the assistant and available sources…' : ''}
      </p>
      {error && (
        <div role="alert" className="my-3 text-red-800 text-sm">
          {error}{' '}
          {retry && (
            <button
              className="btn-secondary mt-2"
              disabled={loading}
              onClick={() => send(retry.query, retry)}
            >
              Retry question
            </button>
          )}
        </div>
      )}
      <form
        className="mt-4"
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
      >
        <label htmlFor="question" className="block font-semibold text-sm mb-1">
          Your question
        </label>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            id="question"
            ref={questionRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask a question…"
            className="input-field min-w-0"
            readOnly={loading}
          />
          <button
            className="btn-primary shrink-0"
            type="submit"
            aria-disabled={loading || input.trim().length < 2}
          >
            Send question
          </button>
        </div>
      </form>
    </div>
  );
}
