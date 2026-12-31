import { chromium } from 'playwright-core';

const BASE_URL = 'http://127.0.0.1:5182';
const OUTPUT = '/tmp/gv-e2e';
const COGNITO_PATTERN = 'https://cognito-idp.us-east-1.amazonaws.com/**';
const API_PATTERN = 'https://a1dymv7r3f.execute-api.us-east-1.amazonaws.com/**';
const VIEWPORTS = [
  { width: 390, height: 844 },
  { width: 375, height: 667 },
];

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function base64Url(value) {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

function observe(page) {
  const pageErrors = [];
  const consoleErrors = [];
  const failedRequests = [];
  const trackRequests = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('requestfailed', (request) => failedRequests.push(`${request.method()} ${request.url()}: ${request.failure()?.errorText ?? 'failed'}`));
  page.on('request', (request) => {
    if (request.url().endsWith('/login-track.svg')) trackRequests.push(request.url());
  });
  return { pageErrors, consoleErrors, failedRequests, trackRequests };
}

function verifyClean(observed, label) {
  assert(observed.pageErrors.length === 0, `${label} page errors: ${observed.pageErrors.join(' | ')}`);
  assert(observed.consoleErrors.length === 0, `${label} console errors: ${observed.consoleErrors.join(' | ')}`);
  assert(observed.failedRequests.length === 0, `${label} failed requests: ${observed.failedRequests.join(' | ')}`);
}

async function mockCognito(page) {
  await page.route(COGNITO_PATTERN, async (route) => {
    const target = route.request().headers()['x-amz-target'] ?? '';
    if (target.endsWith('.InitiateAuth')) {
      await new Promise((resolve) => setTimeout(resolve, 700));
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ChallengeName: 'PASSWORD_VERIFIER' }) });
      return;
    }
    await route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
  });
}

async function verifyAuthLayout(page, viewport, state) {
  const label = `${state} ${viewport.width}x${viewport.height}`;
  const metrics = await page.evaluate(() => {
    const rect = (element) => {
      const box = element.getBoundingClientRect();
      return { left: box.left, top: box.top, right: box.right, bottom: box.bottom, width: box.width, height: box.height };
    };
    const shell = document.querySelector('.auth-shell');
    const track = document.querySelector('.auth-track');
    const card = document.querySelector('.auth-card');
    const wordmark = document.querySelector('.auth-wordmark');
    const controls = [...document.querySelectorAll('.auth-card input, .auth-card button')].map((element) => ({
      tag: element.tagName,
      text: element.textContent?.trim() ?? '',
      ...rect(element),
    }));
    return {
      viewport: { width: innerWidth, height: innerHeight },
      document: {
        width: document.documentElement.scrollWidth,
        height: document.documentElement.scrollHeight,
        bodyWidth: document.body.scrollWidth,
        bodyHeight: document.body.scrollHeight,
        scrollX,
        scrollY,
      },
      shell: shell ? { ...rect(shell), clientHeight: shell.clientHeight, scrollHeight: shell.scrollHeight, overflow: getComputedStyle(shell).overflow } : null,
      track: track ? {
        ...rect(track),
        alt: track.getAttribute('alt'),
        ariaHidden: track.getAttribute('aria-hidden'),
        complete: track.complete,
        naturalWidth: track.naturalWidth,
        naturalHeight: track.naturalHeight,
        objectFit: getComputedStyle(track).objectFit,
        objectPosition: getComputedStyle(track).objectPosition,
      } : null,
      card: card ? rect(card) : null,
      wordmark: wordmark ? rect(wordmark) : null,
      controls,
    };
  });

  assert(metrics.document.width <= viewport.width + 1 && metrics.document.bodyWidth <= viewport.width + 1, `${label} horizontal scroll: ${JSON.stringify(metrics.document)}`);
  assert(metrics.document.height <= viewport.height + 1 && metrics.document.bodyHeight <= viewport.height + 1, `${label} vertical scroll: ${JSON.stringify(metrics.document)}`);
  assert(metrics.document.scrollX === 0 && metrics.document.scrollY === 0, `${label} starts scrolled: ${JSON.stringify(metrics.document)}`);
  assert(metrics.shell && Math.abs(metrics.shell.width - viewport.width) <= 1 && Math.abs(metrics.shell.height - viewport.height) <= 1, `${label} shell does not cover viewport: ${JSON.stringify(metrics.shell)}`);
  assert(metrics.shell.overflow === 'hidden' && metrics.shell.scrollHeight <= metrics.shell.clientHeight + 1, `${label} shell content is clipped or scrollable: ${JSON.stringify(metrics.shell)}`);
  assert(metrics.track && metrics.track.alt === '' && metrics.track.ariaHidden === 'true', `${label} track is not decorative: ${JSON.stringify(metrics.track)}`);
  assert(metrics.track.complete && metrics.track.naturalWidth === 390 && metrics.track.naturalHeight === 844, `${label} track did not load at authored size: ${JSON.stringify(metrics.track)}`);
  assert(metrics.track.objectFit === 'cover' && metrics.track.objectPosition === '50% 100%', `${label} track focal point changed: ${JSON.stringify(metrics.track)}`);
  assert(metrics.card && metrics.card.left >= 0 && metrics.card.right <= viewport.width && metrics.card.top >= 0 && metrics.card.bottom <= viewport.height, `${label} card is out of bounds: ${JSON.stringify(metrics.card)}`);
  assert(metrics.wordmark && metrics.wordmark.left >= 0 && metrics.wordmark.right <= viewport.width && metrics.wordmark.top >= 0 && metrics.wordmark.bottom <= metrics.card.top, `${label} wordmark is out of bounds: ${JSON.stringify(metrics.wordmark)}`);
  assert(metrics.controls.length > 0, `${label} has no form controls`);
  for (const control of metrics.controls) {
    assert(control.left >= metrics.card.left - 1 && control.right <= metrics.card.right + 1, `${label} ${control.tag} exceeds card horizontally: ${JSON.stringify(control)}`);
    assert(control.top >= metrics.card.top - 1 && control.bottom <= metrics.card.bottom + 1, `${label} ${control.tag} exceeds card vertically: ${JSON.stringify(control)}`);
    assert(control.left >= 0 && control.right <= viewport.width && control.top >= 0 && control.bottom <= viewport.height, `${label} ${control.tag} exceeds viewport: ${JSON.stringify(control)}`);
  }

  return metrics;
}

async function capture(page, viewport, state) {
  const path = `${OUTPUT}/auth-track-${viewport.width}-${state}.png`;
  await page.screenshot({ path });
  return path;
}

async function checkAuth(browser, viewport) {
  const context = await browser.newContext({ viewport, reducedMotion: 'reduce' });
  const page = await context.newPage();
  const observed = observe(page);
  await mockCognito(page);
  const screenshots = [];
  const layouts = {};

  try {
    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await page.getByRole('heading', { name: 'Sign in', exact: true }).waitFor();
    await page.locator('.intro').waitFor({ state: 'detached', timeout: 5_000 });
    layouts.signin = await verifyAuthLayout(page, viewport, 'Sign in');
    assert(await page.getByLabel('Email').isVisible(), 'Sign in email label is not associated');
    assert(await page.getByLabel('Password').isVisible(), 'Sign in password label is not associated');
    screenshots.push(await capture(page, viewport, 'signin'));

    await page.getByRole('button', { name: 'New here? Create an account', exact: true }).click();
    await page.getByRole('heading', { name: 'Create your account', exact: true }).waitFor();
    for (const name of ['First name', 'Last name', 'Email', 'Password']) assert(await page.getByLabel(name, { exact: true }).isVisible(), `Create account ${name} label is not associated`);
    layouts.create = await verifyAuthLayout(page, viewport, 'Create account');
    screenshots.push(await capture(page, viewport, 'create'));

    await page.getByLabel('First name', { exact: true }).fill('Track');
    await page.getByLabel('Last name', { exact: true }).fill('Tester');
    await page.getByLabel('Email', { exact: true }).fill('track@example.test');
    await page.getByLabel('Password', { exact: true }).fill('Starting1Line');
    await page.getByRole('button', { name: 'Create account', exact: true }).click();
    await page.getByRole('heading', { name: 'Confirm your email', exact: true }).waitFor();
    assert(await page.getByLabel('Code from your email', { exact: true }).isVisible(), 'Confirmation code label is not associated');
    layouts.confirm = await verifyAuthLayout(page, viewport, 'Confirmation');
    screenshots.push(await capture(page, viewport, 'confirm'));

    await page.getByRole('button', { name: 'Back to sign in', exact: true }).click();
    await page.getByRole('button', { name: 'Forgot password', exact: true }).click();
    await page.getByRole('heading', { name: 'Reset your password', exact: true }).waitFor();
    layouts.forgot = await verifyAuthLayout(page, viewport, 'Forgot password');
    screenshots.push(await capture(page, viewport, 'forgot'));

    await page.getByLabel('Email', { exact: true }).fill('track@example.test');
    await page.getByRole('button', { name: 'Send reset code', exact: true }).click();
    await page.getByRole('heading', { name: 'Choose a new password', exact: true }).waitFor();
    for (const name of ['Email', 'Code from your email', 'New password']) assert(await page.getByLabel(name, { exact: true }).isVisible(), `Reset ${name} label is not associated`);
    layouts.reset = await verifyAuthLayout(page, viewport, 'Reset password');
    screenshots.push(await capture(page, viewport, 'reset'));

    await page.getByRole('button', { name: 'Back to sign in', exact: true }).click();
    await page.getByLabel('Email', { exact: true }).fill('error@example.test');
    await page.getByLabel('Password', { exact: true }).fill('Starting1Line');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await page.getByRole('button', { name: 'One moment…', exact: true }).waitFor();
    layouts.loading = await verifyAuthLayout(page, viewport, 'Loading');
    screenshots.push(await capture(page, viewport, 'loading'));
    await page.getByRole('alert').waitFor();
    layouts.error = await verifyAuthLayout(page, viewport, 'Error');
    screenshots.push(await capture(page, viewport, 'error'));

    assert(observed.trackRequests.length === 1, `Auth ${viewport.width}x${viewport.height} requested the track ${observed.trackRequests.length} times`);
    verifyClean(observed, `Auth ${viewport.width}x${viewport.height}`);
    return {
      viewport: `${viewport.width}x${viewport.height}`,
      states: Object.fromEntries(Object.entries(layouts).map(([state, value]) => [state, {
        card: value.card,
        controls: value.controls.length,
        scroll: value.document,
      }])),
      trackRequests: observed.trackRequests.length,
      screenshots,
      pageErrors: observed.pageErrors,
      consoleErrors: observed.consoleErrors,
      failedRequests: observed.failedRequests,
    };
  } finally {
    await context.close();
  }
}

async function checkHome(browser, viewport) {
  const sub = `auth-track-home-${viewport.width}`;
  const idToken = `${base64Url({ alg: 'none', typ: 'JWT' })}.${base64Url({
    sub,
    email: 'home@example.test',
    given_name: 'Home',
    family_name: 'Tester',
  })}.signature`;
  const auth = {
    idToken,
    accessToken: 'home-access-token',
    refreshToken: 'home-refresh-token',
    expiresAt: Date.now() + 60 * 60 * 1000,
  };
  const docs = {
    SETTINGS: {
      sk: 'SETTINGS',
      updatedAt: Date.now(),
      data: {
        unit: 'lb',
        goal: 'strength',
        barWeight: 45,
        jumpRun: 1,
        weeklyGoal: 5,
        voice: true,
        beeps: false,
        restSec: 90,
        appleHealth: false,
        setupDone: true,
        coachLaunch: 1,
        profile: { firstName: 'Home', lastName: 'Tester' },
      },
    },
  };

  const context = await browser.newContext({ viewport, reducedMotion: 'reduce' });
  await context.addInitScript(
    ({ authValue, docsValue, userSub }) => {
      localStorage.setItem('gv.auth', JSON.stringify(authValue));
      localStorage.setItem(`gv.${userSub}.docs`, JSON.stringify(docsValue));
      localStorage.setItem(`gv.${userSub}.outbox`, '[]');
      localStorage.setItem(`gv.${userSub}.active`, 'null');
    },
    { authValue: auth, docsValue: docs, userSub: sub },
  );
  const page = await context.newPage();
  const observed = observe(page);
  await page.route(API_PATTERN, async (route) => {
    const body = route.request().method() === 'GET' ? JSON.stringify({ items: [] }) : '{}';
    await route.fulfill({ status: 200, contentType: 'application/json', body });
  });

  try {
    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await page.getByText('Set up your plan', { exact: true }).waitFor();
    await page.locator('.intro').waitFor({ state: 'detached', timeout: 5_000 });
    const result = await page.evaluate(() => ({
      authShells: document.querySelectorAll('.auth-shell').length,
      authTracks: document.querySelectorAll('.auth-track, img[src="/login-track.svg"]').length,
      htmlBackground: getComputedStyle(document.documentElement).backgroundColor,
      bodyBackground: getComputedStyle(document.body).backgroundColor,
    }));
    assert(result.authShells === 0 && result.authTracks === 0, `Home ${viewport.width}x${viewport.height} retained auth background markup: ${JSON.stringify(result)}`);
    assert(observed.trackRequests.length === 0, `Home ${viewport.width}x${viewport.height} requested login-track.svg`);
    assert(result.htmlBackground === 'rgb(255, 255, 255)', `Home ${viewport.width}x${viewport.height} root is not white: ${JSON.stringify(result)}`);
    verifyClean(observed, `Home ${viewport.width}x${viewport.height}`);
    const screenshot = await capture(page, viewport, 'home');
    return { viewport: `${viewport.width}x${viewport.height}`, ...result, trackRequests: observed.trackRequests.length, screenshot };
  } finally {
    await context.close();
  }
}

const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
});

const auth = [];
const home = [];
try {
  for (const viewport of VIEWPORTS) auth.push(await checkAuth(browser, viewport));
  for (const viewport of VIEWPORTS) home.push(await checkHome(browser, viewport));
} finally {
  await browser.close();
}

console.log(JSON.stringify({ browser: 'Google Chrome via playwright-core', port: 5182, auth, home }, null, 2));
