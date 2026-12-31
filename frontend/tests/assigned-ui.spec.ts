import { test, expect, chromium, type Page } from '@playwright/test';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
const scheme = {
  id: 'TEST-1',
  name: 'Test education scheme',
  department: 'Test department',
  state: 'Karnataka',
  description: 'Test scheme',
  benefits: 'Example benefits',
  eligibility_rules: [{ field: 'age', operator: '>=', value: 18, description: 'Age' }],
};
const results = [
  {
    scheme_id: scheme.id,
    scheme_name: scheme.name,
    overall_status: 'INELIGIBLE',
    criteria_results: [
      {
        criterion: 'Residence',
        result: 'NEEDS_VERIFICATION',
        user_value: null,
        required_value: 'Karnataka',
        explanation: 'Not provided',
      },
      { criterion: 'Age', result: 'FAIL', user_value: 17, required_value: 18, explanation: 'Below minimum' },
      {
        criterion: 'Student',
        result: 'PASS',
        user_value: true,
        required_value: true,
        explanation: 'Matches',
      },
    ],
  },
];
async function mockApi(page: Page) {
  let profile: Record<string, unknown> = { age: 17, state: 'Karnataka', student_status: true };
  await page.route('**/api/**', async (route) => {
    const { pathname } = new URL(route.request().url());
    let json: unknown;
    if (pathname === '/api/auth/session') json = {};
    else if (pathname === '/api/profile') {
      if (route.request().method() === 'POST')
        profile = Object.fromEntries(
          Object.entries({ ...profile, ...route.request().postDataJSON() }).filter(([, v]) => v != null),
        );
      json = profile;
    } else if (pathname === '/api/eligibility/schemes') json = { schemes: [scheme], total: 1 };
    else if (pathname === '/api/eligibility/check') json = { results, total_schemes_evaluated: 1 };
    else if (pathname === '/api/eligibility/schemes/TEST-1') json = scheme;
    else if (pathname === '/api/schemes/TEST-1/evidence')
      json = {
        evidence: [
          {
            scheme_id: scheme.id,
            source_title: 'Test reference',
            source_url: 'https://example.org/test-source',
            content: 'Reference snippet',
          },
        ],
      };
    else return route.fulfill({ status: 404, json: { detail: 'Not found' } });
    await route.fulfill({ json });
  });
  await page.goto('/');
}
async function nav(page: Page, name: string) {
  const toggle = page.getByRole('button', { name: 'Open navigation menu' });
  if (await toggle.isVisible()) await toggle.click();
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('button', { name, exact: true })
    .click();
}
test('catalog failures are explicit and retry recovers; keyboard opens exact scheme', async ({ page }) => {
  await mockApi(page);
  let fail = true;
  await page.route('**/api/eligibility/schemes', (route) =>
    fail
      ? route.fulfill({ status: 503, json: { detail: 'offline' } })
      : route.fulfill({ json: { schemes: [scheme] } }),
  );
  await nav(page, 'Find schemes');
  await expect(page.getByRole('alert')).toContainText('Could not load');
  await page.getByRole('button', { name: 'Browse demo examples instead' }).click();
  await expect(page.getByText('Demo examples — the live catalog could not be reached.')).toBeVisible();
  fail = false;
  await page.getByRole('button', { name: 'Retry live catalog' }).click();
  const card = page.getByRole('button', { name: scheme.name });
  await card.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: scheme.name })).toBeVisible();
  await page.getByRole('button', { name: 'Review scheme sources' }).click();
  await expect(page.getByRole('link', { name: /Open source: Test reference/ })).toHaveAttribute(
    'href',
    'https://example.org/test-source',
  );
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page.getByRole('heading', { name: scheme.name })).toBeVisible();
});
test('guided profile and results separate missing, unmet and matched criteria, preserve filter and source context', async ({
  page,
}) => {
  await mockApi(page);
  await nav(page, 'My details');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('spinbutton', { name: 'Age (optional)' }).fill('121');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('alert')).toContainText('Enter an age');
  await expect(page.locator('#profile-age')).toBeFocused();
  await page.getByRole('spinbutton', { name: 'Age (optional)' }).fill('17');
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Check possible matches' }).click();
  await expect(page.getByRole('heading', { name: 'Missing information (1)' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Unmet requirements (1)' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Matched requirements (1)' })).toBeVisible();
  const scan = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(scan.violations.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) }))).toEqual([]);
  const filter = page.getByRole('button', { name: '1 Does not match' });
  await filter.click();
  await page.getByRole('button', { name: 'Scheme sources' }).click();
  await expect(page.getByText('Reference snippet')).toBeVisible();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(filter).toHaveAttribute('aria-pressed', 'true');
});
test('document validation, unreadable results, comparison labels and non-mutating examples', async ({
  page,
}) => {
  await mockApi(page);
  let uploads = 0;
  await page.route('**/api/documents/upload', async (route) => {
    uploads++;
    const json = {
      filename: 'test.pdf',
      document_type: 'Certificate',
      verification_status: 'NEEDS_REVIEW',
      extracted_data: {},
      profile_comparison: [],
      summary: 'No readable certificate fields were found.',
    };
    await route.fulfill({ json });
  });
  await nav(page, 'Documents');
  await expect(page.getByText(/Maximum 10 MB/)).toBeVisible();
  const upload = page.locator('input[type=file]');
  await upload.setInputFiles({ name: 'bad.txt', mimeType: 'text/plain', buffer: Buffer.from('x') });
  await expect(page.getByRole('alert')).toContainText('Choose a PDF');
  await upload.setInputFiles({
    name: 'large.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.alloc(10 * 1024 * 1024 + 1),
  });
  await expect(page.getByRole('alert')).toContainText('exceeds 10 MB');
  expect(uploads).toBe(0);
  await upload.setInputFiles({
    name: 'test.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-test'),
  });
  await expect(page.getByText('No readable certificate fields were found.')).toBeVisible();
  await expect(page.getByText(/No readable fields were returned/)).toBeVisible();
  await page.getByRole('button', { name: /Karnataka Domicile Certificate/ }).click();
  await expect(page.getByRole('heading', { name: /Demo example: Karnataka/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Use.*example|Delete/i })).toHaveCount(0);
  expect(uploads).toBe(1);
});
test('assistant language, filters, history, multiple citations, fallback and retry', async ({ page }) => {
  await mockApi(page);
  const requests: any[] = [];
  let fail = false;
  await page.route('**/api/assistant/query', async (route) => {
    const request = route.request().postDataJSON();
    requests.push(request);
    if (fail) return route.fulfill({ status: 503, json: {} });
    await route.fulfill({
      json: {
        language: request.language,
        response: 'उत्तर: ಯೋಜನೆಯ ಮಾಹಿತಿ',
        disclaimer: 'Confirm with authority.',
        sources: [
          {
            scheme_id: scheme.id,
            scheme_name: scheme.name,
            source_title: 'First source',
            source_url: 'https://example.org/first',
            matched_snippet: 'First extract',
          },
          {
            scheme_id: scheme.id,
            scheme_name: scheme.name,
            source_title: 'Second source',
            source_url: 'https://example.org/second',
            matched_snippet: 'Second extract',
          },
        ],
      },
    });
  });
  await nav(page, 'Ask');
  await page.getByLabel('Answer language').selectOption('hi');
  await page.getByLabel('State filter').selectOption('Karnataka');
  await page.getByLabel('Category preference').selectOption('OBC');
  await page.getByLabel('Your question').fill('Tell me about the scheme');
  await page.getByRole('button', { name: 'Send question' }).click();
  await expect(page.getByRole('link', { name: /Second source/ })).toBeVisible();
  expect(requests[0]).toMatchObject({
    language: 'hi',
    state: 'Karnataka',
    category: 'OBC',
    conversation_history: [],
  });
  fail = true;
  await page.getByLabel('Your question').fill('What documents?');
  await page.getByRole('button', { name: 'Send question' }).click();
  await expect(page.getByText('Demo example — not a live answer')).toBeVisible();
  expect(requests[1].conversation_history.map((t: any) => t.role)).toEqual(['user', 'assistant']);
  fail = false;
  await page.getByRole('button', { name: 'Retry question' }).click();
  await expect(page.getByText('Demo example — not a live answer')).toHaveCount(0);
  expect(requests[2]).toEqual(requests[1]);
  await page
    .getByRole('button', { name: `View ${scheme.name} details` })
    .first()
    .click();
  await expect(page.getByRole('heading', { name: scheme.name })).toBeVisible();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page.getByText('What documents?')).toBeVisible();
});
test('mobile navigation, Escape focus, narrow layouts and keyboard labels', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 780 });
  await mockApi(page);
  const toggle = page.getByRole('button', { name: 'Open navigation menu' });
  await toggle.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Close navigation menu' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(toggle).toBeFocused();
  for (const name of ['Find schemes', 'My details', 'Documents', 'Ask']) {
    await nav(page, name);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  }
  await page.getByLabel('Answer language').selectOption('kn');
  await expect(page.getByLabel('Your question')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('core pages have no detected WCAG A/AA violations in the browser scan', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mockApi(page);
  for (const name of ['Find schemes', 'My details', 'Documents', 'Ask']) {
    await nav(page, name);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    // Wait for the catalog/profile content to settle rather than scanning loading UI.
    if (name === 'Find schemes') await expect(page.getByRole('button', { name: scheme.name })).toBeVisible();
    if (name === 'My details') await expect(page.getByLabel('State or union territory')).toBeVisible();
    const scan = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    expect(
      scan.violations.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) })),
      name,
    ).toEqual([]);
  }
});

test('missing source URL stays unlinked and a failed upload is recoverable', async ({ page }) => {
  await mockApi(page);
  await page.route('**/api/assistant/query', (route) =>
    route.fulfill({
      json: {
        language: 'en',
        response: 'No citation link',
        disclaimer: 'Confirm requirements.',
        sources: [
          { scheme_id: scheme.id, scheme_name: scheme.name, source_title: 'Reference without URL' },
          {
            scheme_id: scheme.id,
            scheme_name: scheme.name,
            source_title: 'Invalid URL',
            source_url: 'javascript:alert(1)',
          },
        ],
      },
    }),
  );
  await nav(page, 'Ask');
  await page.getByLabel('Your question').fill('Any reference?');
  await page.getByRole('button', { name: 'Send question' }).click();
  await expect(page.getByText('No source URL provided.')).toHaveCount(2);
  await expect(page.getByRole('link', { name: /Open source:/ })).toHaveCount(0);
  await nav(page, 'Documents');
  let failed = true;
  await page.route('**/api/documents/upload', (route) =>
    failed
      ? route.fulfill({ status: 415, json: { detail: 'File could not be read.' } })
      : route.fulfill({
          json: {
            filename: 'test.pdf',
            document_type: 'Certificate',
            verification_status: 'VERIFIED',
            extracted_data: { state: 'Karnataka', document_number: 'TEST' },
            profile_comparison: [
              {
                field_name: 'state',
                extracted_value: 'Karnataka',
                profile_value: 'Karnataka',
                status: 'MATCH',
                match: true,
              },
            ],
            summary: 'Extracted document fields match the citizen profile.',
          },
        }),
  );
  const upload = page.locator('input[type=file]');
  const file = { name: 'test.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-test') };
  await upload.setInputFiles(file);
  await expect(page.getByRole('alert')).toContainText('File could not be read.');
  failed = false;
  await upload.setInputFiles(file);
  await expect(page.getByText('Profile fields match', { exact: true })).toBeVisible();
  await expect(page.getByText('document number', { exact: true })).toBeVisible();
  await expect(page.getByText('state · Matches profile', { exact: true })).toBeVisible();
});

// Tab through actual document order rather than setting focus on each target.
async function tabTo(page: Page, locator: import('@playwright/test').Locator) {
  for (let i = 0; i < 50; i++) {
    if (await locator.evaluate((el) => el === document.activeElement)) return;
    await page.keyboard.press('Tab');
  }
  throw new Error('Control was not reachable using Tab: ' + locator);
}

test('keyboard skip link, profile review, and document disclosure focus', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 760 });
  await mockApi(page);
  await expect(page).toHaveTitle('Home | SchemeSaathi');
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: 'Skip to main content' });
  await expect(skip).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
  const start = page.getByRole('button', { name: 'Check possible eligibility' });
  await tabTo(page, start);
  expect(await start.evaluate((el) => el.matches(':focus-visible'))).toBe(true);
  await page.keyboard.press('Enter');
  await expect(page).toHaveTitle('My details | SchemeSaathi');
  await expect(page.getByLabel('State or union territory')).toBeVisible();

  for (let i = 0; i < 4; i++) {
    const next = page.getByRole('button', { name: 'Continue', exact: true });
    await tabTo(page, next);
    await page.keyboard.press('Enter');
  }
  await expect(page.getByRole('heading', { name: 'Review before checking matches' })).toBeFocused();
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuetext', 'Review your answers');
  await tabTo(page, page.getByRole('button', { name: 'Check possible matches' }));
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Your possible matches' })).toBeVisible();
  await expect(page.getByRole('status')).toContainText('1 result shown');

  await nav(page, 'Documents');
  const demo = page.getByRole('button', { name: /Karnataka Domicile Certificate/ });
  await tabTo(page, demo);
  await page.keyboard.press('Enter');
  const heading = page.getByRole('heading', { name: /Demo example: Karnataka/ });
  await expect(heading).toBeFocused();
  await expect(demo).toHaveAttribute('aria-expanded', 'true');
  const close = page.getByRole('button', { name: 'Close example' });
  await tabTo(page, close);
  await page.keyboard.press('Enter');
  await expect(demo).toBeFocused();
  await expect(demo).toHaveAttribute('aria-expanded', 'false');
});

test('reflow of populated matches and long Hindi/Kannada assistant replies at narrow width', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 480 });
  await mockApi(page);
  const assertReflow = async () => {
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    expect(await page.locator('header').evaluate((el) => getComputedStyle(el).position)).not.toBe('sticky');
  };
  await nav(page, 'My details');
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await page.getByRole('button', { name: 'Check possible matches' }).click();
  await expect(page.getByRole('heading', { name: 'Missing information (1)' })).toBeVisible();
  await assertReflow();
  await page.getByText('Review comparison details').click();
  await assertReflow();

  await page.route('**/api/assistant/query', (route) => {
    const { language } = route.request().postDataJSON();
    const content =
      language === 'hi'
        ? 'योजना की पात्रता और आवश्यक दस्तावेज़ों की जानकारी '.repeat(12)
        : 'ಯೋಜನೆಯ ಅರ್ಹತೆ ಮತ್ತು ಅಗತ್ಯ ದಾಖಲೆಗಳ ಮಾಹಿತಿ '.repeat(12);
    return route.fulfill({
      json: { language, response: content, sources: [], disclaimer: 'Confirm with authority.' },
    });
  });
  await nav(page, 'Ask');
  for (const language of ['hi', 'kn']) {
    await page.getByLabel('Answer language').selectOption(language);
    await page.getByLabel('Your question').fill('Please explain eligibility and documents');
    await page.getByRole('button', { name: 'Send question' }).click();
    const response = page.locator(`[role=log] p[lang="${language}"]`);
    await expect(response).toBeVisible();
    expect((await response.textContent())!.length).toBeGreaterThan(200);
    await assertReflow();
  }
  // Text-only enlargement is separate from a narrow viewport: test that
  // controls and content remain reachable at twice the base text size.
  await page.setViewportSize({ width: 640, height: 760 });
  await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(640);
  await expect(page.getByLabel('Your question')).toBeVisible();
});

test('keyboard focus has a visible high-contrast outline when forced colors are supported', async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await mockApi(page);
  test.skip(
    !(await page.evaluate(() => matchMedia('(forced-colors: active)').matches)),
    'Browser does not emulate forced colors',
  );
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to main content' })).toBeFocused();
  const style = await page.getByRole('link', { name: 'Skip to main content' }).evaluate((el) => {
    const s = getComputedStyle(el);
    return { style: s.outlineStyle, width: parseFloat(s.outlineWidth) };
  });
  expect(style.style).not.toBe('none');
  expect(style.width).toBeGreaterThanOrEqual(2);
});

// Chrome's tabs.setZoom changes the actual per-tab browser zoom, unlike CSS
// zoom, device scale factor, pinch zoom, or just resizing a viewport.
test('Chromium browser zoom to 200% and 400% keeps core navigation and controls reachable', async ({
  browserName,
}) => {
  test.skip(
    browserName !== 'chromium' || !!process.env.CHROMIUM_PATH,
    'Requires full bundled Chromium with extension support',
  );
  test.setTimeout(60_000);
  const temp = await mkdtemp(join(tmpdir(), 'scheme-zoom-'));
  const extension = join(temp, 'extension');
  await mkdir(extension);
  await writeFile(
    join(extension, 'manifest.json'),
    JSON.stringify({
      manifest_version: 3,
      name: 'SchemeSaathi test zoom',
      version: '1.0.0',
      permissions: ['tabs'],
      background: { service_worker: 'worker.js' },
    }),
  );
  await writeFile(join(extension, 'worker.js'), 'chrome.runtime.onInstalled.addListener(() => {});');
  const context = await chromium.launchPersistentContext(join(temp, 'profile'), {
    channel: 'chromium',
    headless: true,
    viewport: null,
    baseURL: 'http://127.0.0.1:4173',
    args: [
      `--disable-extensions-except=${extension}`,
      `--load-extension=${extension}`,
      '--window-size=1280,900',
    ],
  });
  try {
    const page = context.pages()[0] ?? (await context.newPage());
    await mockApi(page);
    const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
    const originalWidth = await page.evaluate(() => window.innerWidth);
    expect(originalWidth).toBeGreaterThanOrEqual(1200);
    for (const factor of [2, 4]) {
      const zoom = await worker.evaluate(
        async ({ factor, url }) => {
          const api = (globalThis as any).chrome.tabs;
          const tabs = await api.query({});
          const tab = tabs.find((candidate: any) => candidate.url === url);
          if (!tab) throw new Error('Could not find SchemeSaathi test tab');
          await api.setZoom(tab.id, factor);
          return await api.getZoom(tab.id);
        },
        { factor, url: page.url() },
      );
      // Chrome reports zoom as a floating-point value (400% can be 3.9999999999999996).
      expect(zoom).toBeCloseTo(factor, 6);
      await expect
        .poll(async () => await page.evaluate(() => window.innerWidth))
        .toBeLessThanOrEqual(Math.ceil(originalWidth / factor) + 2);
      for (const name of ['Find schemes', 'My details', 'Documents', 'Ask']) {
        await nav(page, name);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        const widths = await page.evaluate(() => ({
          scroll: document.documentElement.scrollWidth,
          viewport: document.documentElement.clientWidth,
        }));
        expect(widths.scroll, `${name} at ${factor * 100}% browser zoom`).toBeLessThanOrEqual(
          widths.viewport + 1,
        );
      }
      await expect(page.getByLabel('Your question')).toBeVisible();
    }
  } finally {
    await context.close();
    await rm(temp, { recursive: true, force: true });
  }
});
