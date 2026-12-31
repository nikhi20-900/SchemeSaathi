import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  MapPin,
  GraduationCap,
  Users,
  IndianRupee,
  AlertTriangle,
} from 'lucide-react';
import type { UserProfileDraft } from '../types';

interface ProfileProps {
  profile: UserProfileDraft;
  saving: boolean;
  onUseDetails: (profile: UserProfileDraft) => Promise<void> | void;
}

const STATES = [
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chhattisgarh',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
];

const CATEGORIES = ['General', 'OBC', 'SC', 'ST', 'EWS', '2A', '2B', '3A', '3B'];
const EDUCATION_LEVELS = [
  'Below 10th',
  '10th Pass',
  '12th Pass',
  'Diploma',
  'Undergraduate',
  'Postgraduate',
  'Professional',
  'PhD',
];
const STEPS = [
  { title: 'Location', icon: MapPin },
  { title: 'Education', icon: GraduationCap },
  { title: 'Category', icon: Users },
  { title: 'Income', icon: IndianRupee },
];

const displayAnswer = (value: unknown) => {
  if (value === undefined || value === null || value === '') {
    return <span className="text-slate-600">Not provided — may need verification</span>;
  }
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  return String(value);
};

export default function Profile({ profile, saving, onUseDetails }: ProfileProps) {
  const [form, setForm] = useState<UserProfileDraft>({ ...profile });
  const [step, setStep] = useState(0);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    setForm({ ...profile });
  }, [profile]);

  useEffect(() => {
    headingRef.current?.focus();
  }, [step]);

  const update = <K extends keyof UserProfileDraft>(field: K, value: UserProfileDraft[K]) => {
    setForm((current) => ({ ...current, [field]: value }));
    setValidationError(null);
    setSubmitError(null);
  };

  const validateStep = () => {
    if (
      step === 1 &&
      form.age !== undefined &&
      (!Number.isInteger(form.age) || form.age < 1 || form.age > 120)
    ) {
      return 'Enter an age from 1 to 120, or leave it blank if you are unsure.';
    }
    if (
      step === 3 &&
      form.annual_income !== undefined &&
      (!Number.isFinite(form.annual_income) || form.annual_income < 0)
    ) {
      return 'Enter an income of ₹0 or more, or leave it blank if you are unsure.';
    }
    return null;
  };

  const continueFlow = () => {
    const error = validateStep();
    if (error) {
      setValidationError(error);
      document.getElementById(step === 1 ? 'profile-age' : 'profile-income')?.focus();
      return;
    }
    setValidationError(null);
    setStep((current) => Math.min(current + 1, STEPS.length));
  };

  const goBack = () => {
    setValidationError(null);
    setStep((current) => Math.max(current - 1, 0));
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving || submitting) return;
    if (step < STEPS.length) {
      continueFlow();
      return;
    }

    setSubmitting(true);
    setSubmitError(null);
    // The profile endpoint patches only supplied fields; explicitly clear unanswered
    // form fields rather than accidentally retaining an older saved answer.
    const answers = Object.fromEntries(
      ['state', 'district', 'education', 'course', 'age', 'student_status', 'category', 'annual_income'].map(
        (field) => [field, form[field] ?? null],
      ),
    ) as UserProfileDraft;
    try {
      await onUseDetails(answers);
    } catch {
      setSubmitError('Could not save these details. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const progress = Math.min(step + 1, STEPS.length);
  const CurrentIcon = step < STEPS.length ? STEPS[step].icon : Check;

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-8">
      <div>
        <h1 className="text-2xl font-bold text-charcoal-900 mb-1">Find schemes that may fit</h1>
        <p className="text-sm text-charcoal-700/70 mb-5">
          Answer a few optional questions. You can skip anything you do not know.
        </p>

        <div
          role="note"
          className="mb-6 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0" />
            <div>
              <p className="font-semibold">Session profile and data notice</p>
              <p className="mt-1">
                Your answers are saved to this browser’s anonymous profile and are separated from other
                sessions. There is no account recovery; clearing this site’s cookies or letting the session
                expire ends access.
              </p>
            </div>
          </div>
        </div>

        <div className="mb-6">
          <div className="mb-2 flex items-center justify-between text-xs font-semibold text-charcoal-700">
            <span>
              {step < STEPS.length
                ? `Step ${progress} of ${STEPS.length}: ${STEPS[step].title}`
                : 'Review your answers'}
            </span>
            <span>{Math.round((progress / STEPS.length) * 100)}%</span>
          </div>
          <div
            role="progressbar"
            aria-label="Profile flow progress"
            aria-valuemin={1}
            aria-valuemax={STEPS.length}
            aria-valuenow={progress}
            aria-valuetext={
              step < STEPS.length
                ? `Step ${progress} of ${STEPS.length}: ${STEPS[step].title}`
                : 'Review your answers'
            }
            className="h-2 overflow-hidden rounded-full bg-linen-200"
          >
            <div
              className="h-full rounded-full bg-terracotta-500 transition-all"
              style={{ width: `${(progress / STEPS.length) * 100}%` }}
            />
          </div>
          <ol className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2">
            {STEPS.map((item, index) => {
              const Icon = item.icon;
              return (
                <li key={item.title}>
                  <span
                    aria-current={step === index ? 'step' : undefined}
                    className={`flex items-center gap-1.5 text-[11px] sm:text-xs ${step === index ? 'font-bold text-charcoal-900' : index < step ? 'font-medium text-sage-700' : 'text-slate-600'}`}
                  >
                    <Icon aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                    <span className="break-words">{item.title}</span>
                  </span>
                </li>
              );
            })}
          </ol>
        </div>

        <form onSubmit={handleSubmit} noValidate className="civic-card rounded-2xl p-5 sm:p-6">
          <p role="status" className="text-sm">{saving || submitting ? 'Saving your reviewed details…' : ''}</p>
          <fieldset disabled={saving || submitting} aria-label="Profile answers" className="min-w-0">
          {step < STEPS.length ? (
            <>
              <h2 ref={headingRef} tabIndex={-1} className="text-lg font-bold text-charcoal-900">
                {STEPS[step].title}
              </h2>

              {step === 0 && (
                <fieldset className="mt-4 space-y-4">
                  <legend className="sr-only">Location details</legend>
                  <div>
                    <label htmlFor="profile-state" className="block text-sm font-semibold text-charcoal-800">
                      State or union territory
                    </label>
                    <p id="state-help" className="mt-1 text-xs text-charcoal-700/70">
                      This helps find schemes run by your state. You can skip it if you are unsure.
                    </p>
                    <select
                      id="profile-state"
                      value={form.state ?? ''}
                      onChange={(e) => update('state', e.target.value || undefined)}
                      aria-describedby="state-help"
                      className="select-field mt-2 min-h-11 w-full"
                    >
                      <option value="">Not sure / skip</option>
                      {STATES.map((state) => (
                        <option key={state} value={state}>
                          {state}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="profile-district"
                      className="block text-sm font-semibold text-charcoal-800"
                    >
                      District <span className="font-normal text-slate-600">(optional)</span>
                    </label>
                    <p id="district-help" className="mt-1 text-xs text-charcoal-700/70">
                      Some local schemes depend on your district.
                    </p>
                    <input
                      id="profile-district"
                      type="text"
                      value={form.district ?? ''}
                      onChange={(e) => update('district', e.target.value || undefined)}
                      aria-describedby="district-help"
                      className="input-field mt-2 min-h-11 w-full"
                      autoComplete="address-level2"
                    />
                  </div>
                </fieldset>
              )}

              {step === 1 && (
                <fieldset className="mt-4 space-y-4">
                  <legend className="sr-only">Education details</legend>
                  <div>
                    <label
                      htmlFor="profile-education"
                      className="block text-sm font-semibold text-charcoal-800"
                    >
                      Highest education completed
                    </label>
                    <p id="education-help" className="mt-1 text-xs text-charcoal-700/70">
                      Schemes may have different study-level requirements. Leave it blank if you are not sure.
                    </p>
                    <select
                      id="profile-education"
                      value={form.education ?? ''}
                      onChange={(e) => update('education', e.target.value || undefined)}
                      aria-describedby="education-help"
                      className="select-field mt-2 min-h-11 w-full"
                    >
                      <option value="">Not sure / skip</option>
                      {EDUCATION_LEVELS.map((level) => (
                        <option key={level} value={level}>
                          {level}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="profile-course" className="block text-sm font-semibold text-charcoal-800">
                      Course or field of study <span className="font-normal text-slate-600">(optional)</span>
                    </label>
                    <p id="course-help" className="mt-1 text-xs text-charcoal-700/70">
                      This helps compare course-specific requirements.
                    </p>
                    <input
                      id="profile-course"
                      type="text"
                      value={form.course ?? ''}
                      onChange={(e) => update('course', e.target.value || undefined)}
                      aria-describedby="course-help"
                      className="input-field mt-2 min-h-11 w-full"
                      autoComplete="off"
                    />
                  </div>
                  <div>
                    <label htmlFor="profile-age" className="block text-sm font-semibold text-charcoal-800">
                      Age <span className="font-normal text-slate-600">(optional)</span>
                    </label>
                    <p id="age-help" className="mt-1 text-xs text-charcoal-700/70">
                      Some schemes set age limits. We only use this answer to compare those requirements.
                    </p>
                    <input
                      id="profile-age"
                      type="number"
                      value={form.age ?? ''}
                      onChange={(e) =>
                        update('age', e.target.value === '' ? undefined : Number(e.target.value))
                      }
                      min={1}
                      max={120}
                      step={1}
                      aria-invalid={!!validationError}
                      aria-describedby={validationError ? 'age-help age-error' : 'age-help'}
                      className="input-field mt-2 min-h-11 w-full"
                      inputMode="numeric"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="profile-student"
                      className="block text-sm font-semibold text-charcoal-800"
                    >
                      Currently enrolled as a student?{' '}
                      <span className="font-normal text-slate-600">(optional)</span>
                    </label>
                    <select
                      id="profile-student"
                      value={form.student_status === undefined ? '' : form.student_status ? 'yes' : 'no'}
                      onChange={(e) =>
                        update('student_status', e.target.value === '' ? undefined : e.target.value === 'yes')
                      }
                      className="select-field mt-2 min-h-11 w-full"
                    >
                      <option value="">Not sure / skip</option>
                      <option value="yes">Yes</option>
                      <option value="no">No</option>
                    </select>
                  </div>
                </fieldset>
              )}

              {step === 2 && (
                <fieldset className="mt-4">
                  <legend className="sr-only">Category details</legend>
                  <label htmlFor="profile-category" className="block text-sm font-semibold text-charcoal-800">
                    Social category, if applicable
                  </label>
                  <p id="category-help" className="mt-1 text-xs text-charcoal-700/70">
                    This can be sensitive. Some schemes have category-specific requirements. You may skip
                    this; relevant results will say they need verification.
                  </p>
                  <select
                    id="profile-category"
                    value={form.category ?? ''}
                    onChange={(e) => update('category', e.target.value || undefined)}
                    aria-describedby="category-help"
                    className="select-field mt-2 min-h-11 w-full"
                  >
                    <option value="">Prefer not to say / not sure</option>
                    {CATEGORIES.map((category) => (
                      <option key={category} value={category}>
                        {category}
                      </option>
                    ))}
                  </select>
                </fieldset>
              )}

              {step === 3 && (
                <fieldset className="mt-4">
                  <legend className="sr-only">Income details</legend>
                  <label htmlFor="profile-income" className="block text-sm font-semibold text-charcoal-800">
                    Approximate annual household income{' '}
                    <span className="font-normal text-slate-600">(₹, optional)</span>
                  </label>
                  <p id="income-help" className="mt-1 text-xs text-charcoal-700/70">
                    Income limits are common in scheme rules. This is sensitive information; you can skip it
                    and check the requirements later.
                  </p>
                  <div className="mt-2 flex items-center gap-2">
                    <span aria-hidden="true" className="text-sm font-semibold text-charcoal-700">
                      ₹
                    </span>
                    <input
                      id="profile-income"
                      type="number"
                      value={form.annual_income ?? ''}
                      onChange={(e) =>
                        update('annual_income', e.target.value === '' ? undefined : Number(e.target.value))
                      }
                      min={0}
                      step="any"
                      aria-invalid={!!validationError}
                      aria-describedby={validationError ? 'income-help income-error' : 'income-help'}
                      className="input-field min-h-11 w-full"
                      inputMode="decimal"
                    />
                  </div>
                </fieldset>
              )}

              {validationError && (
                <p
                  id={step === 1 ? 'age-error' : 'income-error'}
                  role="alert"
                  className="mt-3 text-sm font-medium text-red-700"
                >
                  {validationError}
                </p>
              )}
              <p className="mt-4 text-xs text-slate-600">
                Every answer is optional. Leaving a detail blank means schemes that depend on it may need
                verification.
              </p>
            </>
          ) : (
            <section aria-labelledby="review-heading">
              <h2
                ref={headingRef}
                tabIndex={-1}
                id="review-heading"
                className="text-lg font-bold text-charcoal-900"
              >
                Review before checking matches
              </h2>
              <p className="mt-1 text-sm text-charcoal-700/70">
                Check each answer. Use an Edit button to change it; unanswered details will remain unknown.
              </p>
              <div className="mt-4 space-y-3">
                {[
                  {
                    title: 'Location',
                    index: 0,
                    values: [
                      ['State', form.state],
                      ['District', form.district],
                    ],
                  },
                  {
                    title: 'Education',
                    index: 1,
                    values: [
                      ['Education', form.education],
                      ['Course', form.course],
                      ['Age', form.age],
                      ['Currently a student', form.student_status],
                    ],
                  },
                  { title: 'Category', index: 2, values: [['Social category', form.category]] },
                  {
                    title: 'Income',
                    index: 3,
                    values: [
                      [
                        'Annual household income',
                        form.annual_income === undefined
                          ? undefined
                          : `₹${form.annual_income.toLocaleString('en-IN')}`,
                      ],
                    ],
                  },
                ].map((section) => (
                  <div key={section.title} className="rounded-xl border border-linen-300 bg-white p-4">
                    <div className="flex items-center justify-between gap-3">
                      <h3 className="font-semibold text-charcoal-900">{section.title}</h3>
                      <button
                        type="button"
                        onClick={() => setStep(section.index)}
                        className="min-h-10 rounded-lg border border-charcoal-700 px-3 text-sm font-semibold text-charcoal-800 hover:bg-linen-100 focus:outline-none focus:ring-2 focus:ring-charcoal-800"
                      >
                        Edit {section.title.toLowerCase()}
                      </button>
                    </div>
                    <dl className="mt-2 grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2">
                      {section.values.map(([label, value]) => (
                        <div key={String(label)}>
                          <dt className="text-xs text-slate-600">{label}</dt>
                          <dd className="text-sm font-medium text-charcoal-900">{displayAnswer(value)}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                ))}
              </div>
              <p className="mt-4 rounded-lg bg-linen-100 p-3 text-xs text-charcoal-800">
                Only the answers shown above are saved to your anonymous session and used for eligibility
                evaluation.
              </p>
              {submitError && (
                <p role="alert" className="mt-3 text-sm font-medium text-red-700">
                  {submitError}
                </p>
              )}
            </section>
          )}

          <div className="mt-6 flex flex-col gap-3 border-t border-linen-200 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <button
              type="button"
              onClick={goBack}
              disabled={step === 0 || submitting}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-linen-400 px-4 text-sm font-semibold text-charcoal-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <ArrowLeft aria-hidden="true" className="h-4 w-4" />
              Back
            </button>
            {step < STEPS.length ? (
              <button
                key="continue"
                type="button"
                onClick={(event) => {
                  event.preventDefault();
                  continueFlow();
                }}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-charcoal-800 px-5 text-sm font-semibold text-white hover:bg-charcoal-700 focus:outline-none focus:ring-2 focus:ring-charcoal-800 focus:ring-offset-2"
              >
                Continue
                <ArrowRight aria-hidden="true" className="h-4 w-4" />
              </button>
            ) : (
              <button
                key="submit"
                type="submit"
                disabled={submitting}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-terracotta-500 px-5 text-sm font-semibold text-white hover:bg-terracotta-600 disabled:cursor-wait disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-terracotta-600 focus:ring-offset-2"
              >
                <CurrentIcon aria-hidden="true" className="h-4 w-4" />
                {submitting ? 'Checking…' : 'Check possible matches'}
              </button>
            )}
          </div>
          </fieldset>
        </form>
      </div>
    </div>
  );
}
