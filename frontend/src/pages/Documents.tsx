import React, { useEffect, useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import { uploadDocument, type DocumentUploadResult } from '../services/api';
import { ErrorState } from '../components/LoadingState';
import { comparisonLabel, displayValue, validateDocument } from '../utils/presentation';

interface DemoSampleDoc {
  id: string;
  name: string;
  status: 'VERIFIED' | 'MISMATCH' | 'NEEDS_REVIEW';
  summary: string;
  fields: {
    label: string;
    extracted: string;
    profileValue: string;
    match: boolean;
  }[];
}

const SAMPLE_DOCUMENTS: DemoSampleDoc[] = [
  {
    id: 'karnataka-domicile',
    name: 'Karnataka Domicile Certificate (Form 3)',
    status: 'VERIFIED',
    summary:
      'Example: the document lists Karnataka residence for 12 years, which matches the sample requirement of 7 years.',
    fields: [
      { label: 'Applicant Name', extracted: 'Nikhil Kumar', profileValue: 'Nikhil Kumar', match: true },
      { label: 'Domicile State', extracted: 'Karnataka', profileValue: 'Karnataka', match: true },
      { label: 'District', extracted: 'Bengaluru Urban', profileValue: 'Bengaluru Urban', match: true },
      {
        label: 'Continuous Residence',
        extracted: '12 Years',
        profileValue: '≥ 7 Years required',
        match: true,
      },
    ],
  },
  {
    id: 'income-cert',
    name: 'Annual Income Certificate (Form 16/Tahsildar)',
    status: 'VERIFIED',
    summary: 'Example: the listed household income matches the sample profile amount.',
    fields: [
      { label: 'Applicant Name', extracted: 'Nikhil Kumar', profileValue: 'Nikhil Kumar', match: true },
      { label: 'Annual Income', extracted: '₹2,40,000', profileValue: '₹2,40,000', match: true },
      {
        label: 'Income Threshold Check',
        extracted: 'Below ₹2,50,000 limit',
        profileValue: '≤ ₹2,50,000',
        match: true,
      },
    ],
  },
  {
    id: 'caste-cert',
    name: 'Caste & Category Certificate (Category 2A)',
    status: 'VERIFIED',
    summary: 'Example: the listed category matches the sample profile.',
    fields: [
      { label: 'Applicant Name', extracted: 'Nikhil Kumar', profileValue: 'Nikhil Kumar', match: true },
      { label: 'Category', extracted: 'Category 2A (OBC)', profileValue: '2A', match: true },
      {
        label: 'Gazette Sub-caste Ref',
        extracted: 'Sl. No. 44 (Recognized)',
        profileValue: 'Recognized',
        match: true,
      },
    ],
  },
  {
    id: 'mismatch-sample',
    name: 'Discrepancy Sample: High Income Certificate',
    status: 'MISMATCH',
    summary:
      'Extracted annual income (₹4,80,000) exceeds declared profile amount (₹2,40,000) and crosses the ₹2,50,000 welfare ceiling.',
    fields: [
      { label: 'Applicant Name', extracted: 'Nikhil Kumar', profileValue: 'Nikhil Kumar', match: true },
      { label: 'Annual Income', extracted: '₹4,80,000', profileValue: '₹2,40,000', match: false },
      {
        label: 'Threshold Ceiling',
        extracted: 'Exceeds ₹2,50,000 limit',
        profileValue: 'Exceeded',
        match: false,
      },
    ],
  },
];

type UploadReview = {
  revision: number;
  id: number;
  filename: string;
  progress: string | null;
  result: DocumentUploadResult | null;
  error: string;
};
const emptyReview = (revision: number): UploadReview => ({
  revision,
  id: 0,
  filename: '',
  progress: null,
  result: null,
  error: '',
});

export default function Documents({
  revision,
  profileSaving,
  onStatus,
}: {
  revision: number;
  profileSaving: boolean;
  onStatus: (s: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const demoTrigger = useRef<HTMLButtonElement | null>(null);
  const demoHeading = useRef<HTMLHeadingElement>(null);
  const [selectedDoc, setSelectedDoc] = useState<DemoSampleDoc | null>(null);
  const [review, setReview] = useState(() => emptyReview(revision));
  const nextUpload = useRef(0);
  // Never show a previous profile/session's comparison, even before the effect runs.
  const { result, error, progress, filename } = review.revision === revision ? review : emptyReview(revision);
  useEffect(() => {
    setReview((current) => (current.revision === revision ? current : emptyReview(revision)));
  }, [revision]);

  useEffect(() => {
    if (selectedDoc) demoHeading.current?.focus();
  }, [selectedDoc]);

  const closeExample = () => {
    setSelectedDoc(null);
    demoTrigger.current?.focus();
  };

  useEffect(() => {
    onStatus(
      progress
        ? 'Review in progress'
        : error
          ? 'Upload needs attention'
          : result
            ? 'Review available'
            : 'No current review',
    );
  }, [progress, result, error, onStatus]);
  const handleUpload = async (file?: File) => {
    if (!file || profileSaving || progress) return;
    setSelectedDoc(null);
    const id = ++nextUpload.current;
    const validation = validateDocument(file);
    setReview({
      ...emptyReview(revision),
      id,
      filename: file.name,
      error: validation || '',
      progress: validation ? null : 'Preparing upload…',
    });
    if (validation) return;
    // Late completion or progress must not overwrite a newer review or resurrect
    // sensitive details after the profile/session revision has been invalidated.
    const updateReview = (changes: Partial<UploadReview>) => {
      setReview((current) =>
        current.id === id && current.revision === revision ? { ...current, ...changes } : current,
      );
    };
    try {
      const response = await uploadDocument(file, (stage, percent) => {
        updateReview({
          progress:
            stage === 'upload'
              ? `Uploading document${percent == null ? '…' : ` — ${percent}%`}`
              : 'Upload sent. Waiting for text extraction and profile comparison…',
        });
      });
      updateReview({ result: response, progress: null });
    } catch (e) {
      updateReview({
        error: e instanceof Error ? e.message : 'Document upload failed. Choose a file to try again.',
        progress: null,
      });
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6">
      <h1 className="text-2xl font-bold">Your documents</h1>
      <p className="mt-2 text-slate-700">
        Review text extracted from a document and how it compares with your saved details at upload time.
        Saving your profile or changing sessions clears previous reviews.
      </p>
      <p
        role="note"
        className="my-4 rounded-lg bg-amber-50 border border-amber-200 p-4 text-sm text-amber-950"
      >
        <strong>OCR can make mistakes.</strong> A match is only a comparison with your profile, not proof of
        authenticity or confirmation by the issuing authority. This is a prototype; use non-sensitive test
        documents.
      </p>
      <section
        className="civic-card rounded-xl p-5 mb-5 drop"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          void handleUpload(e.dataTransfer.files[0]);
        }}
      >
        <h2 className="font-bold">Upload a document</h2>
        <p>Drop one file here or choose it from your device.</p>
        <p id="file-requirements" className="text-sm text-slate-700 my-2">
          PDF, JPG, JPEG or PNG · Maximum 10 MB. Choose a clear, legible file.
        </p>
        <button
          className="btn-primary"
          type="button"
          aria-disabled={!!progress || profileSaving}
          onClick={() => {
            if (!progress && !profileSaving) input.current?.click();
          }}
          aria-describedby="file-requirements"
        >
          <Upload aria-hidden="true" size={16} /> Choose document
        </button>
        <input
          ref={input}
          type="file"
          accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            void handleUpload(file);
          }}
          disabled={!!progress || profileSaving}
        />
        {filename && <p className="mt-2 text-sm break-words">Selected: {filename}</p>}
        <div role="status" aria-live="polite" className="mt-3 text-sm">
          {profileSaving
            ? 'Wait for your profile save to finish before uploading.'
            : progress ||
              (result
                ? 'Document processing finished. Review the results below.'
                : revision > 0 && !filename
                  ? 'Earlier document reviews were cleared. Choose a document to compare with your saved profile.'
                  : '')}
        </div>
        {!profileSaving && error && <ErrorState message={error} onRetry={() => input.current?.click()} />}
        {!profileSaving && result && (
          <section className="mt-4 border-t pt-4">
            <h3 className="font-bold">Uploaded document review</h3>
            <p className="text-sm mt-1 break-words">
              {result.filename} · {result.document_type}
            </p>
            <p className="font-semibold mt-2">{comparisonLabel(result.verification_status)}</p>
            <p className="text-sm text-slate-700 mt-1">{result.summary}</p>
            <h4 className="font-semibold mt-4">Extracted fields</h4>
            {Object.keys(result.extracted_data).length ? (
              <dl className="grid sm:grid-cols-2 gap-2 mt-2">
                {Object.entries(result.extracted_data).map(([key, value]) => (
                  <div className="bg-slate-50 rounded-lg p-3 break-words" key={key}>
                    <dt className="text-sm text-slate-600">{key.replace(/_/g, ' ')}</dt>
                    <dd>{displayValue(value)}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="mt-2 text-sm">
                No readable fields were returned. Choose a clearer document or review the original manually.
              </p>
            )}
            <h4 className="font-semibold mt-4">Profile comparison</h4>
            {result.profile_comparison.length ? (
              <div className="space-y-2 mt-2">
                {result.profile_comparison.map((c) => (
                  <div className="border rounded-lg p-3 text-sm break-words" key={c.field_name}>
                    <p className="font-semibold">
                      {c.field_name.replace(/_/g, ' ')} · {comparisonLabel(c.status)}
                    </p>
                    <p>Document: {displayValue(c.extracted_value)}</p>
                    <p>Profile at comparison: {displayValue(c.profile_value)}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm mt-2">No profile fields could be compared.</p>
            )}
          </section>
        )}
      </section>
      <section className="civic-card rounded-xl p-5">
        <h2 className="font-bold">Demo examples</h2>
        <p className="text-sm text-slate-600 mt-1 mb-4">
          Fictional sample values only. Opening these examples never uploads files or changes your session
          profile.
        </p>
        <div className="grid sm:grid-cols-2 gap-2">
          {SAMPLE_DOCUMENTS.map((doc) => (
            <button
              type="button"
              key={doc.id}
              aria-expanded={selectedDoc?.id === doc.id}
              aria-controls="demo-document-detail"
              disabled={!!progress}
              className={`rounded-lg border p-3 text-left min-h-11 ${selectedDoc?.id === doc.id ? 'border-blue-800 bg-blue-50' : 'border-slate-300'}`}
              onClick={(event) => {
                demoTrigger.current = event.currentTarget;
                setSelectedDoc(doc);
              }}
            >
              <strong className="block text-sm">{doc.name}</strong>
              <span className="text-xs text-slate-600">
                Demo · {doc.status === 'VERIFIED' ? 'Example match' : 'Example difference'}
              </span>
            </button>
          ))}
        </div>
        <section id="demo-document-detail" hidden={!selectedDoc} className="border-t mt-5 pt-4">
          {selectedDoc && (
            <>
              <h3 ref={demoHeading} tabIndex={-1} className="font-bold">
                Demo example: {selectedDoc.name}
              </h3>
              <p className="text-sm mt-2">{selectedDoc.summary}</p>
              <div className="space-y-2 mt-4">
                {selectedDoc.fields.map((field) => (
                  <div className="border rounded-lg p-3 text-sm break-words" key={field.label}>
                    <p className="font-semibold">
                      {field.label} · {field.match ? 'Example match' : 'Example difference'}
                    </p>
                    <p>Sample document: {field.extracted}</p>
                    <p>Sample comparison value: {field.profileValue}</p>
                  </div>
                ))}
              </div>
              <button className="btn-secondary mt-4" onClick={closeExample}>
                Close example
              </button>
            </>
          )}
        </section>
      </section>
    </div>
  );
}
