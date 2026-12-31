# UI/UX acceptance and verification

This work builds on the Phase 1 and guided profile changes already merged into
main. It is restricted to the frontend issues assigned to the frontend owner.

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

## Run checks

From `frontend`:

```sh
npm ci
npm run build
npx playwright install --with-deps chromium
npm run test:e2e
```

Tests use a built frontend and intercepted synthetic API responses; no actual
certificate, personal profile, provider calls or production data are used.
Set `CHROMIUM_PATH` to an existing Chromium executable if needed.

Local verification: TypeScript and Vite production build passed; all seven Chromium browser tests passed, including the 320px layout and automated WCAG scans. The browser tests run in frontend CI.

## Remaining limitations
- No authorized deletion or retention endpoint is available in the current
  backend. The UI intentionally does not offer these features; #26 is separate.
- The API returns sample catalog rules and does not expose review/version
  provenance. Source records may be missing; the UI never invents them.
- Assistant reply language is requested from the backend, not a full interface
  translation. Language correctness depends on the provider. The current
  API does not expose whether its own answer is provider-generated or a
  server-side fallback.
- Automated Chromium tests are not a full accessibility certification. A manual
  screen-reader review, real browser zoom testing, and cross-browser/assistive
  technology checks remain necessary before closing #16 or production rollout.
- Browser tests mock the current contracts; live OCR and provider integration
  need separate backend acceptance checks.
