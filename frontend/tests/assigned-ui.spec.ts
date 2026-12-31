import { test, expect, type Page } from '@playwright/test';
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
