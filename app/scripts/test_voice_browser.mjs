import { chromium } from 'playwright-core';

const BASE_URL = 'http://127.0.0.1:5181';
const API_PATTERN = 'https://a1dymv7r3f.execute-api.us-east-1.amazonaws.com/**';
const USER_SUB = 'voice62-browser-user';
const viewports = [
  { width: 390, height: 844 },
  { width: 375, height: 667 },
];

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function base64Url(value) {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

const idToken = `${base64Url({ alg: 'none', typ: 'JWT' })}.${base64Url({
  sub: USER_SUB,
  email: 'browser@example.test',
  given_name: 'Browser',
  family_name: 'Check',
})}.signature`;
const auth = {
  idToken,
  accessToken: 'browser-access-token',
  refreshToken: 'browser-refresh-token',
  expiresAt: Date.now() + 60 * 60 * 1000,
};
const settings = {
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
  profile: { firstName: 'Browser', lastName: 'Check' },
};

function settingsDocs() {
  return {
    SETTINGS: {
      sk: 'SETTINGS',
      updatedAt: Date.now(),
      data: settings,
    },
  };
}

function strengthSession() {
  const now = Date.now();
  return {
    id: 'voice62-strength',
    type: 'strength',
    title: 'Push Day',
    startedAt: new Date(now - 2_000).toISOString(),
    goal: 'strength',
    unit: 'lb',
    timer: { idx: 0, since: now - 2_000 },
    items: [
      {
        key: 'bench-press',
        name: 'Bench Press',
        group: 'Chest',
        tracking: 'weighted',
        targetSets: 3,
        sets: [],
        activeSec: 0,
        startedAt: new Date(now - 2_000).toISOString(),
        warmup: { weight: 45, reps: 5, at: new Date(now - 2_000).toISOString() },
      },
    ],
  };
}

async function installMockMedia(context) {
  await context.addInitScript(() => {
    const media = { played: [], loaded: [], paused: [] };
    class BrowserMockAudio {
      constructor() {
        this.preload = '';
        this.src = '';
        this.currentTime = 0;
        this.listeners = new Map();
      }
      load() {
        media.loaded.push({ src: this.src, preload: this.preload });
      }
      pause() {
        media.paused.push(this.src);
      }
      play() {
        media.played.push(this.src);
        queueMicrotask(() => this.emit('ended'));
        return Promise.resolve();
      }
      removeAttribute(name) {
        if (name === 'src') this.src = '';
      }
      addEventListener(type, listener) {
        const listeners = this.listeners.get(type) ?? new Set();
        listeners.add(listener);
        this.listeners.set(type, listeners);
      }
      removeEventListener(type, listener) {
        this.listeners.get(type)?.delete(listener);
      }
      emit(type) {
        for (const listener of [...(this.listeners.get(type) ?? [])]) {
          if (typeof listener === 'function') listener(new Event(type));
          else listener.handleEvent(new Event(type));
        }
      }
    }
    Object.defineProperty(window, 'Audio', { configurable: true, writable: true, value: BrowserMockAudio });
    window.__voice62Media = media;
  });
}

async function seedSignedIn(context, { docs = {}, active = null } = {}) {
  await context.addInitScript(
    ({ authValue, docsValue, activeValue, sub }) => {
      localStorage.setItem('gv.auth', JSON.stringify(authValue));
      localStorage.setItem(`gv.${sub}.docs`, JSON.stringify(docsValue));
      localStorage.setItem(`gv.${sub}.outbox`, '[]');
      localStorage.setItem(`gv.${sub}.active`, JSON.stringify(activeValue));
    },
    { authValue: auth, docsValue: docs, activeValue: active, sub: USER_SUB },
  );
}

async function mockApi(page) {
  await page.route(API_PATTERN, async (route) => {
    const body = route.request().method() === 'GET' ? JSON.stringify({ items: [] }) : JSON.stringify({});
    await route.fulfill({ status: 200, contentType: 'application/json', body });
  });
}

function observe(page) {
  const pageErrors = [];
  const consoleErrors = [];
  const audioRequests = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('request', (request) => {
    if (/\/audio\/coach\//.test(request.url())) audioRequests.push(request.url());
  });
  return { pageErrors, consoleErrors, audioRequests };
}

function verifyClean(observed, label) {
  assert(observed.pageErrors.length === 0, `${label} page errors: ${observed.pageErrors.join(' | ')}`);
  assert(observed.consoleErrors.length === 0, `${label} console errors: ${observed.consoleErrors.join(' | ')}`);
}

function verifyNoAudioRequests(observed, label) {
  assert(observed.audioRequests.length === 0, `${label} made coach audio requests: ${observed.audioRequests.join(', ')}`);
}

async function dimensions(page) {
  return page.evaluate(() => ({
    innerWidth,
    innerHeight,
    scrollWidth: document.documentElement.scrollWidth,
    scrollHeight: document.documentElement.scrollHeight,
    scrollX,
    scrollY,
    noScroll: document.body.classList.contains('no-scroll'),
    bodyOverflow: getComputedStyle(document.body).overflow,
  }));
}

function verifyFits(size, label) {
  assert(size.scrollWidth <= size.innerWidth + 1, `${label} has horizontal overflow: ${JSON.stringify(size)}`);
  assert(size.scrollHeight <= size.innerHeight + 1, `${label} has vertical overflow: ${JSON.stringify(size)}`);
}

async function newPage(browser, viewport, signedIn) {
  const context = await browser.newContext({ viewport, reducedMotion: 'reduce' });
  await installMockMedia(context);
  if (signedIn) await seedSignedIn(context, signedIn);
  const page = await context.newPage();
  await mockApi(page);
  return { context, page, observed: observe(page) };
}

async function checkHarness(browser, viewport) {
  const { context, page, observed } = await newPage(browser, viewport);
  try {
    await page.goto(`${BASE_URL}/scripts/voice_browser_harness.html`, { waitUntil: 'networkidle' });
    await page.getByTestId('run').click();
    await page.waitForFunction(() => ['passed', 'failed'].includes(document.querySelector('[data-testid="status"]')?.getAttribute('data-status') ?? ''));
    const status = await page.getByTestId('status').getAttribute('data-status');
    const raw = (await page.getByTestId('result').textContent()) ?? '';
    assert(status === 'passed', `Voice harness failed: ${raw}`);
    const summary = JSON.parse(raw);
    const size = await dimensions(page);
    verifyFits(size, `Harness ${viewport.width}x${viewport.height}`);
    verifyClean(observed, `Harness ${viewport.width}x${viewport.height}`);
    verifyNoAudioRequests(observed, `Harness ${viewport.width}x${viewport.height}`);
    return { checks: summary.checks, pageErrors: 0, consoleErrors: 0, realAudioRequests: 0, fitsViewport: true };
  } finally {
    await context.close();
  }
}

async function checkSignIn(browser, viewport) {
  const { context, page, observed } = await newPage(browser, viewport);
  try {
    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await page.getByRole('heading', { name: 'Sign in' }).waitFor();
    verifyClean(observed, `Sign-in ${viewport.width}x${viewport.height}`);
    verifyNoAudioRequests(observed, `Sign-in ${viewport.width}x${viewport.height}`);
    return { coachAudioRequests: 0, pageErrors: 0, consoleErrors: 0 };
  } finally {
    await context.close();
  }
}

async function checkSetup(browser, viewport) {
  const { context, page, observed } = await newPage(browser, viewport, { docs: {}, active: null });
  try {
    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await page.getByRole('heading', { name: "Let's set up your plan" }).waitFor();
    const size = await dimensions(page);
    verifyFits(size, `Setup ${viewport.width}x${viewport.height}`);
    verifyClean(observed, `Setup ${viewport.width}x${viewport.height}`);
    verifyNoAudioRequests(observed, `Setup ${viewport.width}x${viewport.height}`);
    return { coachAudioRequests: 0, pageErrors: 0, consoleErrors: 0, fitsViewport: true };
  } finally {
    await context.close();
  }
}

async function checkHomeAndSettings(browser, viewport) {
  const { context, page, observed } = await newPage(browser, viewport, { docs: settingsDocs(), active: null });
  try {
    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await page.getByText('Set up your plan', { exact: true }).waitFor();
    const homeSize = await dimensions(page);
    verifyFits(homeSize, `Home ${viewport.width}x${viewport.height}`);
    verifyNoAudioRequests(observed, `Home ${viewport.width}x${viewport.height}`);
    await page.locator('.intro').waitFor({ state: 'detached', timeout: 5_000 });
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('heading', { name: 'Settings', exact: true }).waitFor();
    await page.getByText('Recorded coach', { exact: true }).first().waitFor();
    await page.getByText(/^Beeps/).waitFor();
    assert((await page.getByText(/generated voice|choose a voice|voice picker|voice style/i).count()) === 0, 'Settings still shows generated voice UI');
    assert((await page.locator('select[aria-label*="voice" i], [role="listbox"][aria-label*="voice" i]').count()) === 0, 'Settings still has a generated voice picker control');
    verifyNoAudioRequests(observed, `Settings ${viewport.width}x${viewport.height}`);
    verifyClean(observed, `Home/Settings ${viewport.width}x${viewport.height}`);
    return {
      homeCoachAudioRequests: 0,
      homeFitsViewport: true,
      recordedCoachLabel: true,
      beepsLabel: true,
      generatedVoicePicker: false,
      settingsCoachAudioRequestsBeforeAction: 0,
      pageErrors: 0,
      consoleErrors: 0,
    };
  } finally {
    await context.close();
  }
}

async function checkWorkout(browser, viewport) {
  const { context, page, observed } = await newPage(browser, viewport, { docs: settingsDocs(), active: strengthSession() });
  try {
    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await page.getByText('Bench Press', { exact: true }).first().waitFor();
    await page.locator('.intro').waitFor({ state: 'detached', timeout: 5_000 });
    await page.waitForTimeout(50);
    const initialPlayed = await page.evaluate(() => window.__voice62Media.played.slice());
    const expectedInitial = [
      '/audio/coach/core/starting-workout.m4a',
      '/audio/coach/strength-plyometrics/strength-bench-press.m4a',
      '/audio/coach/core/set-1-of-3.m4a',
      '/audio/coach/core/starting-weight.m4a',
      '/audio/coach/core/aim-6-8.m4a',
    ];
    assert(
      JSON.stringify(initialPlayed.slice(-expectedInitial.length)) === JSON.stringify(expectedInitial),
      `Strength screen sequence mismatch: ${JSON.stringify(initialPlayed)}`,
    );

    const size = await dimensions(page);
    verifyFits(size, `Strength workout ${viewport.width}x${viewport.height}`);
    assert(size.noScroll && size.scrollX === 0 && size.scrollY === 0, `Workout scrolling is enabled: ${JSON.stringify(size)}`);

    await page.getByRole('button', { name: /Pause/ }).click();
    await page.getByRole('dialog', { name: 'Paused' }).waitFor();
    await page.waitForTimeout(25);
    const beforeResume = await page.evaluate(() => window.__voice62Media.played.length);
    await page.getByRole('button', { name: 'Resume', exact: true }).click();
    await page.getByRole('dialog', { name: 'Paused' }).waitFor({ state: 'detached' });
    await page.waitForTimeout(25);
    const resumePlayed = await page.evaluate((start) => window.__voice62Media.played.slice(start), beforeResume);
    assert(JSON.stringify(resumePlayed) === JSON.stringify(['/audio/coach/core/resumed.m4a']), `Resume replayed extra cues: ${JSON.stringify(resumePlayed)}`);

    verifyNoAudioRequests(observed, `Strength workout ${viewport.width}x${viewport.height}`);
    verifyClean(observed, `Strength workout ${viewport.width}x${viewport.height}`);
    return {
      expectedStrengthSequence: true,
      pauseDialog: true,
      resumeOnlyResumed: true,
      mockedMedia: true,
      realAudioRequests: 0,
      fitsViewport: true,
      pageErrors: 0,
      consoleErrors: 0,
    };
  } finally {
    await context.close();
  }
}

const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
});

const results = [];
try {
  for (const viewport of viewports) {
    results.push({
      viewport: `${viewport.width}x${viewport.height}`,
      signIn: await checkSignIn(browser, viewport),
      setup: await checkSetup(browser, viewport),
      homeAndSettings: await checkHomeAndSettings(browser, viewport),
      workout: await checkWorkout(browser, viewport),
      cueHarness: await checkHarness(browser, viewport),
    });
  }
} finally {
  await browser.close();
}

console.log(JSON.stringify({ browser: 'Google Chrome via playwright-core', port: 5181, results }, null, 2));
