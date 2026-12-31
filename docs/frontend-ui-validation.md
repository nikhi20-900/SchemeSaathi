# UI/UX acceptance and verification

This work builds on the Phase 1 and guided profile changes already merged into
main. It is restricted to the assigned UI/UX issues, including the narrow
assistant response-contract change required by #19.

## Scope
- #18: four main navigation actions, visible focus, accessible loading and error
  states, retry and explicit demo catalog choices. In-app Back preserves the
  previous page and selected scheme, rather than substituting a sample record.
- #20: criterion groups distinguish missing answers, other review needs, unmet
  requirements and matches. Results retain their filter when visiting a scheme
  or its source records. No source freshness or approval is inferred.
- #21: client-side extension, empty-file and size checks; real upload progress
  and a combined server extraction/comparison wait state (the API does not
  expose those two phases independently). All extracted fields and available
  comparisons are displayed. Demo records cannot modify citizen data.
- #19: English, Hindi and Kannada response language preferences, state and
  category options, up to 12 previous conversation turns, all returned citations,
  explicit no-source and unavailable states, localized static demo message,
  retry for the same query/options. Conversation stays in memory during
  navigation, not persisted in browser storage.
- #16: keyboard-operable catalog and mobile menu, Escape focus return, skip
  link, page focus, labelled controls, status announcements, narrower layouts,
  text wrapping, and non-color status labels. Browser regressions exercise
  representative routes, and axe checks WCAG A/AA rules on the catalog, profile, documents, assistant and populated results.
  The follow-up makes the skip link first in the keyboard order, updates page
  titles and landmark names, removes sticky navigation on narrow/short
  viewports, restores focus after closing document examples, preserves stable
  focus during assistant/document requests, and announces completed result counts.

## Run checks

From `frontend`:

```sh
npm ci
npm run build
npx playwright install --with-deps chromium firefox webkit
npm run test:e2e
```

Tests use a built frontend and intercepted synthetic API responses; no actual
certificate, personal profile, provider calls or production data are used.
Use `CHROMIUM_PATH=/path/to/chromium npm run test:e2e -- --project=chromium`
for the local Chromium subset. In that mode, the actual browser zoom test is
skipped because it requires the bundled, extension-capable Chromium.

## Phase 6 verification record

| Core journey / acceptance | Test and result |
| --- | --- |
| Navigation and keyboard order | First Tab reaches skip link; Enter focuses main; mobile Escape returns to toggle. Passed locally. |
| Profile, results and document examples | Tab/Enter complete the profile and reach results; review heading and result live status exposed; closing a demo restores its triggering control. Passed locally. |
| Accessible names, validation, contrast | Existing role/label, validation, retry, status and axe WCAG A/AA assertions on representative pages. Forced-colors outline checked when supported. Passed locally. |
| Responsive layout | Populated/expanded results and long Hindi/Kannada assistant responses fit a 320 CSS px viewport; enlarged root text at 640 CSS px fits; content remains reachable. Passed locally. |
| Browser zoom | Chromium-only test uses an isolated temporary test extension with `chrome.tabs.setZoom` at 200% and 400%; checks that the actual layout viewport shrinks, and visits the four primary pages. CI runs the test with the full bundled Chromium. |
| Cross-engine behavior | The same general regressions run in Chromium, Firefox and WebKit in CI. These are browser engines, not certification of Safari, every Firefox/Chrome release, or assistive technologies. |

Local verification: TypeScript and Vite production build passed; 10 Chromium
browser tests passed, and 1 full-browser-only zoom test was skipped in the local
headless shell. The new CI matrix and actual zoom test are checked on the PR.

## PR #34 review remediation

- #21/#20: saved-profile revisions invalidate in-memory document reviews; late
  responses cannot restore them. The displayed comparison identifies the saved
  value at comparison time, not a guarantee of current profile status.
- #18: one profile save at a time, with review/edit controls disabled during
  the operation. If the citizen navigates elsewhere, completion updates the
  saved profile and results in the background without stealing navigation/focus.
- #19: additive `response_mode` and `response_language` fields distinguish
  generated answers from retrieved template summaries. Requested language
  remains in `language`; English source templates are labeled English, and
  no-results templates use the supported requested locale. Generated text uses
  the existing lightweight primary-script detector (URL text excluded); this
  is not a translation guarantee. Older API responses without metadata are
  visibly unconfirmed, not labeled generated. Sources remain available.
- When an authenticated request receives a 401, clear in-memory profile,
  eligibility, document and conversation state, and require a deliberate retry
  rather than replaying profile saves or certificate uploads into a replacement
  session. This is frontend hygiene, not a replacement for backend authorization
  or cross-tab session-change detection. No stored documents are deleted.
- New synthetic browser regressions cover stale reviews, late upload completion,
  navigation/focus preservation, session expiry/rejected saves, and assistant
  modes/language/citations. Backend tests stub provider responses and cover
  missing key, failure, empty response, script detection and HTTP contract.

## Manual assistive-technology handoff

The following must still be checked with a native screen reader (not available
in the development executor). Use synthetic examples only; do not upload
personal documents. For example, use VoiceOver with Safari or NVDA with
Firefox/Chrome. Record the OS, browser and screen-reader version, observed
announcement, and pass/fail for each row.

| Journey | Expected spoken/focus behavior |
| --- | --- |
| Home and navigation | The skip link is first; page title/main landmark identifies the destination; current navigation control is announced. |
| Profile | Each step heading and progress name/value can be found; required/error descriptions announce with the focused field; review comes before saving. |
| Results | Completion count/filter changes are announced; matched, unmet and missing criteria are distinguishable using speech alone. |
| Documents | Choose document name and file limits are clear; upload progress/completion and errors announce; demo expansion and return focus work. |
| Assistant | Language options are distinguishable; question/retry controls stay reachable; response and available citations are announced; Hindi/Kannada response text carries the reported language attribute; template or unknown-generation mode and mismatch notices are announced. |
| Zoom and forced colors | At actual browser zoom, keyboard focus remains visible, no controls are lost and content reflows; active states are not conveyed only by color. |

These test scripts and this handoff are evidence of accessibility engineering,
not a claim that every screen-reader/browser combination passes.

## Remaining limitations
- No authorized deletion or retention endpoint is available in the current
  backend. The UI intentionally does not offer these features; #26 is separate.
- The API returns sample catalog rules and does not expose review/version
  provenance. Source records may be missing; the UI never invents them.
- Assistant reply language is requested from the backend, not a full interface
  translation. Generated-language detection is heuristic, and source excerpts
  retain their original language. Older backend deployments may omit metadata;
  the frontend labels those responses unconfirmed.
- A native manual screen-reader review remains necessary for spoken
  announcements and real assistive-technology interoperability. Automated
  browser/axe results do not establish WCAG certification. The issue remains
  open while this gate is pending.
- Browser tests mock the current contracts; live OCR and provider integration
  need separate backend acceptance checks.

Out-of-band cookie changes in another tab are not detectable until a protected
request observes an invalid session; document comparisons remain labeled as
comparison-time snapshots. Native screen-reader validation was not possible in
this executor (no native assistive-technology interface or listening access).
