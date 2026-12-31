import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';

const BASE_URL = 'http://127.0.0.1:5183';
const API_PATTERN = 'https://a1dymv7r3f.execute-api.us-east-1.amazonaws.com/**';
const USER_SUB = 'task-8-1-browser-user';
const CLOCK_MS = Date.parse('2027-01-04T12:00:00.000Z');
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
  email: 'task81@example.test',
  given_name: 'Browser',
  family_name: 'Check',
})}.signature`;
const auth = {
  idToken,
  accessToken: 'task-8-1-access-token',
  refreshToken: 'task-8-1-refresh-token',
  expiresAt: CLOCK_MS + 60 * 60 * 1000,
};
const settings = {
  unit: 'lb',
  goal: 'strength',
  barWeight: 45,
  jumpRun: 1,
  weeklyGoal: 4,
  voice: true,
  beeps: true,
  restSec: 90,
  appleHealth: false,
  setupDone: true,
  coachLaunch: 1,
  profile: { firstName: 'Browser', lastName: 'Check' },
};

function setupDocs() {
  return {
    SETTINGS: {
      sk: 'SETTINGS',
      updatedAt: CLOCK_MS,
      data: { ...settings, setupDone: undefined, coachLaunch: 0 },
    },
  };
}

function settingsDocs() {
  return {
    SETTINGS: { sk: 'SETTINGS', updatedAt: CLOCK_MS, data: settings },
  };
}

function timedSession() {
  return {
    id: 'task81-timed',
    type: 'strength',
    title: 'Core Hold',
    startedAt: new Date(CLOCK_MS - 2000).toISOString(),
    goal: 'strength',
    unit: 'lb',
    timer: { idx: 0, since: CLOCK_MS - 2000 },
    items: [
      {
        key: 'planks',
        name: 'Planks',
        group: 'Core',
        tracking: 'timed',
        targetSets: 1,
        sets: [],
        activeSec: 0,
        startedAt: new Date(CLOCK_MS - 2000).toISOString(),
      },
    ],
  };
}

function fitnessState() {
  return {
    v: 1,
    id: 'task81-fitness',
    kind: 'pre',
    startedAt: CLOCK_MS - 10000,
    step: 'pushups',
    phase: 'getready',
    phaseStart: CLOCK_MS - 6000,
    taps: 73,
    pushups: null,
    situps: null,
    restStart: null,
    run: { mode: 'choose' },
    runSeconds: null,
  };
}

function intervalSession(elapsedSec) {
  return {
    id: `task81-interval-${elapsedSec}`,
    type: 'run',
    title: 'Run',
    startedAt: new Date(CLOCK_MS - elapsedSec * 1000).toISOString(),
    items: [],
    runData: { unit: 'mi', points: [], distanceM: 0, splits: [], pausedTotalMs: 0 },
    intervals: {
      plan: { warmupSec: 300, sprints: 4, sprintSec: 30, restSec: 90, cooldownSec: 300 },
      completedSprints: elapsedSec >= 330 ? 1 : 0,
    },
  };
}

async function installMockMedia(context) {
  await context.addInitScript(() => {
    const media = { events: [] };
    const cue = (src) => src.split('/').at(-1)?.replace(/\.m4a$/, '') ?? src;
    class TaskMockAudio {
      constructor() {
        this.preload = '';
        this.src = '';
        this.currentTime = 0;
        this.listeners = new Map();
        this.endTimer = null;
      }
      load() {}
      pause() {
        if (this.endTimer !== null) clearTimeout(this.endTimer);
        this.endTimer = null;
        media.events.push({ type: 'pause', cue: cue(this.src), at: Date.now() });
      }
      play() {
        const id = cue(this.src);
        media.events.push({ type: 'play', cue: id, at: Date.now() });
        const duration = /^number-\d{2}$/.test(id) ? 1000 : 40;
        this.endTimer = setTimeout(() => {
          this.endTimer = null;
          this.emit('ended');
        }, duration);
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
        media.events.push({ type, cue: cue(this.src), at: Date.now() });
        for (const listener of [...(this.listeners.get(type) ?? [])]) {
          if (typeof listener === 'function') listener(new Event(type));
          else listener.handleEvent(new Event(type));
        }
      }
    }
    Object.defineProperty(window, 'Audio', { configurable: true, writable: true, value: TaskMockAudio });
    window.__task81Media = media;
  });
}

async function seedSignedIn(context, { docs = {}, active = null, testState = null } = {}) {
  await context.addInitScript(
    ({ authValue, docsValue, activeValue, testValue, sub }) => {
      if (sessionStorage.getItem('__task81Seeded') === '1') return;
      localStorage.setItem('gv.auth', JSON.stringify(authValue));
      localStorage.setItem(`gv.${sub}.docs`, JSON.stringify(docsValue));
      localStorage.setItem(`gv.${sub}.outbox`, '[]');
      localStorage.setItem(`gv.${sub}.active`, JSON.stringify(activeValue));
      if (testValue) localStorage.setItem(`gv.${sub}.fitnesstest`, JSON.stringify(testValue));
      else localStorage.removeItem(`gv.${sub}.fitnesstest`);
      sessionStorage.setItem('__task81Seeded', '1');
    },
    { authValue: auth, docsValue: docs, activeValue: active, testValue: testState, sub: USER_SUB },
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
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') {
      const location = message.location();
      consoleErrors.push(`${message.text()}${location.url ? ` @ ${location.url}` : ''}`);
    }
  });
  return { pageErrors, consoleErrors };
}

async function dimensions(page) {
  return page.evaluate(() => ({
    width: innerWidth,
    height: innerHeight,
    scrollWidth: document.documentElement.scrollWidth,
    scrollHeight: document.documentElement.scrollHeight,
    bodyOverflow: getComputedStyle(document.body).overflow,
  }));
}

function assertNoHorizontalOverflow(size, label) {
  assert(size.scrollWidth <= size.width + 1, `${label} horizontal overflow: ${JSON.stringify(size)}`);
}

function assertFits(size, label) {
  assertNoHorizontalOverflow(size, label);
  assert(size.scrollHeight <= size.height + 1, `${label} vertical overflow: ${JSON.stringify(size)}`);
}

function assertClean(observed, label) {
  assert(observed.pageErrors.length === 0, `${label} page errors: ${observed.pageErrors.join(' | ')}`);
  assert(observed.consoleErrors.length === 0, `${label} console errors: ${observed.consoleErrors.join(' | ')}`);
}

async function mediaEvents(page) {
  return page.evaluate(() => window.__task81Media.events.map((event) => ({ ...event })));
}

async function clearMedia(page) {
  await page.evaluate(() => {
    window.__task81Media.events.length = 0;
  });
}

function played(events) {
  return events.filter((event) => event.type === 'play').map((event) => event.cue);
}

function assertOrdered(events, sequence, label) {
  assert(JSON.stringify(played(events)) === JSON.stringify(sequence), `${label} play order: ${JSON.stringify(events)}`);
  for (let index = 0; index + 1 < sequence.length; index++) {
    const ended = events.findIndex((event) => event.type === 'ended' && event.cue === sequence[index]);
    const next = events.findIndex((event) => event.type === 'play' && event.cue === sequence[index + 1]);
    assert(ended >= 0 && next > ended, `${label} clipped ${sequence[index]} before ${sequence[index + 1]}: ${JSON.stringify(events)}`);
  }
  assert(!events.some((event) => event.type === 'pause'), `${label} paused an internal member: ${JSON.stringify(events)}`);
}

async function newPage(browser, viewport, seed) {
  const context = await browser.newContext({
    viewport,
    reducedMotion: 'reduce',
    permissions: ['geolocation'],
    geolocation: { latitude: 38.9, longitude: -77.0 },
  });
  await installMockMedia(context);
  await seedSignedIn(context, seed);
  const page = await context.newPage();
  await page.clock.install({ time: CLOCK_MS });
  await mockApi(page);
  return { context, page, observed: observe(page) };
}

async function clickContinue(page) {
  await page.getByRole('button', { name: /continue/i }).click();
}

async function checkSetupMilestones(browser, viewport) {
  const { context, page, observed } = await newPage(browser, viewport, { docs: setupDocs(), active: null });
  try {
    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await page.getByRole('heading', { name: "Let's set up your plan" }).waitFor();
    await page.getByRole('button', { name: /get started/i }).click();
    await page.getByRole('heading', { name: 'About you' }).waitFor();
    await clickContinue(page);
    await page.getByRole('heading', { name: 'What are you training for?' }).waitFor();
    await clickContinue(page);
    await page.getByRole('heading', { name: 'Your level today' }).waitFor();
    await clickContinue(page);
    await page.getByRole('heading', { name: 'Your week' }).waitFor();
    await clickContinue(page);
    await page.getByRole('heading', { name: 'What do you have to work with?' }).waitFor();
    await clickContinue(page);
    await page.getByRole('heading', { name: 'Do you play basketball?' }).waitFor();

    const exactNoLabels = ['No lifting', 'No Plyometrics', 'No Calisthenics', 'No Yoga', 'No Basketball', 'No running'];
    const leaveOut = page.getByRole('group', { name: 'Anything to leave out?' });
    for (const label of exactNoLabels) assert((await leaveOut.getByRole('button', { name: label, exact: true }).count()) === 1, `Missing exclusion ${label}`);
    await leaveOut.getByRole('button', { name: 'No lifting', exact: true }).click();
    await leaveOut.getByRole('button', { name: 'No running', exact: true }).click();
    await clickContinue(page);

    await page.getByRole('heading', { name: 'Your plan' }).waitFor();
    assert((await page.getByText(/fitness test timing|before week 1|in week 1/i).count()) === 0, 'Setup still exposes a test timing choice');
    await page.getByRole('button', { name: '6 months', exact: true }).click();
    const planSize = await dimensions(page);
    assertFits(planSize, `Setup plan ${viewport.width}x${viewport.height}`);
    await clickContinue(page);
    await page.getByRole('heading', { name: 'Test scoring' }).waitFor();
    await page.getByRole('button', { name: /skip scoring/i }).click();

    await page.getByRole('heading', { name: 'Your 26-week plan' }).waitFor();
    await page.getByText('Pre-test · Physical Fitness Test', { exact: true }).waitFor();
    await page.getByText('Mon · Push-ups, sit-ups, 2-mile run', { exact: true }).waitFor();
    const planRow = page.locator('.su-row', { hasText: 'Your plan' });
    await planRow.getByText(/Pre-test before week 1/).waitFor();
    await page.getByRole('button', { name: 'See all answers', exact: true }).click();
    const summaryText = await page.getByRole('dialog', { name: 'Your answers' }).innerText();
    assert(summaryText.includes('No lifting') && summaryText.includes('No running'), `Ready summary lost No labels: ${summaryText}`);
    assert(!summaryText.includes('leave out strength') && !summaryText.includes('leave out run'), `Ready summary exposed ids: ${summaryText}`);
    await page.getByRole('dialog', { name: 'Your answers' }).getByRole('button', { name: 'DONE', exact: true }).click();
    const readySize = await dimensions(page);
    assertFits(readySize, `Setup ready ${viewport.width}x${viewport.height}`);

    await page.getByRole('button', { name: /start my plan/i }).click();
    await page.getByText('Pre-test · Physical Fitness Test', { exact: true }).first().waitFor();
    assert((await page.getByText(/practice test/i).count()) === 0, 'Home exposes a Practice test action');
    await page.getByRole('button', { name: 'My plan', exact: true }).click();
    await page.getByRole('heading', { name: 'My plan', exact: true }).waitFor();
    assert((await page.getByText(/practice test/i).count()) === 0, 'My plan exposes a Practice test action');
    await page.getByRole('button', { name: /Week 13/ }).click();
    await page.getByText('Benchmark test · Physical Fitness Test', { exact: true }).waitFor();
    assertNoHorizontalOverflow(await dimensions(page), `My plan ${viewport.width}x${viewport.height}`);
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('heading', { name: 'Settings', exact: true }).waitFor();
    assert((await page.getByText(/practice test/i).count()) === 0, 'Settings exposes a Practice test action');
    assertNoHorizontalOverflow(await dimensions(page), `Settings ${viewport.width}x${viewport.height}`);
    assertClean(observed, `Setup/milestones ${viewport.width}x${viewport.height}`);

    return {
      exclusions: exactNoLabels,
      noTimingChoice: true,
      readyPlan: 'Pre-test before week 1',
      firstItem: 'Pre-test · Physical Fitness Test',
      benchmark: 'Benchmark test · Physical Fitness Test',
      practiceActions: 0,
      planFits: true,
      readyFits: true,
    };
  } finally {
    await context.close();
  }
}

async function checkTimedStart(browser, viewport) {
  const { context, page, observed } = await newPage(browser, viewport, { docs: settingsDocs(), active: timedSession() });
  try {
    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await page.getByText('Planks', { exact: true }).first().waitFor();
    await page.clock.runFor(500);
    await clearMedia(page);
    await page.getByRole('button', { name: /Start timer/ }).click();
    await page.clock.runFor(3200);
    const complete = await mediaEvents(page);
    const expected = ['number-03', 'number-02', 'number-01', 'go'];
    assertOrdered(complete, expected, 'Timed start');

    await clearMedia(page);
    await page.getByRole('button', { name: /Restart timer/ }).click();
    await page.clock.runFor(250);
    await page.getByRole('button', { name: /Pause/ }).click();
    await page.clock.runFor(100);
    const cancelled = await mediaEvents(page);
    assert(cancelled.some((event) => event.type === 'pause' && event.cue === 'number-03'), `Pause did not cancel timed countdown: ${JSON.stringify(cancelled)}`);
    assert(!cancelled.some((event) => event.type === 'play' && event.cue === 'number-02'), `Timed countdown continued after pause: ${JSON.stringify(cancelled)}`);
    assertFits(await dimensions(page), `Timed workout ${viewport.width}x${viewport.height}`);
    assertClean(observed, `Timed start ${viewport.width}x${viewport.height}`);
    return { order: expected, events: complete, pauseEvents: cancelled, fits: true };
  } finally {
    await context.close();
  }
}

async function checkFitnessTest(browser, viewport) {
  const { context, page, observed } = await newPage(browser, viewport, { docs: settingsDocs(), active: null, testState: fitnessState() });
  try {
    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await page.getByText('Get set', { exact: true }).waitFor();
    await clearMedia(page);
    await page.clock.runFor(4200);
    const readyEvents = await mediaEvents(page);
    const readyExpected = ['number-03', 'number-02', 'number-01', 'go'];
    assertOrdered(readyEvents, readyExpected, 'Fitness get-ready');

    await page.getByText('Count your completed reps. Enter the total when time ends.', { exact: true }).waitFor();
    assert((await page.getByText(/tap each rep|undo/i).count()) === 0, 'Active Push-up phase still has tap or Undo UI');
    assert((await page.locator('button').filter({ hasText: /^Tap/i }).count()) === 0, 'Active Push-up phase still has a tap button');
    assertFits(await dimensions(page), `Fitness active ${viewport.width}x${viewport.height}`);

    await page.evaluate((sub) => {
      const key = `gv.${sub}.fitnesstest`;
      const state = JSON.parse(localStorage.getItem(key));
      state.phase = 'active';
      state.phaseStart = Date.now() - 109000;
      localStorage.setItem(key, JSON.stringify(state));
    }, USER_SUB);
    await page.reload({ waitUntil: 'networkidle' });
    await page.getByText('Count your completed reps. Enter the total when time ends.', { exact: true }).waitFor();
    await clearMedia(page);
    await page.clock.runFor(12000);
    const finishEvents = await mediaEvents(page);
    const finishExpected = ['number-10', 'number-09', 'number-08', 'number-07', 'number-06', 'number-05', 'number-04', 'number-03', 'number-02', 'number-01', 'stop'];
    assertOrdered(finishEvents, finishExpected, 'Fitness finish');

    await page.getByRole('heading', { name: 'How many reps did you complete?' }).waitFor();
    const input = page.getByLabel('Completed reps');
    const confirm = page.getByRole('button', { name: 'Confirm', exact: true });
    assert((await input.inputValue()) === '', 'Rep entry did not start blank');
    assert(await confirm.isDisabled(), 'Blank rep entry enabled Confirm');

    await input.fill('0');
    assert(!(await confirm.isDisabled()), '0 reps was rejected');
    await input.fill('300');
    assert(!(await confirm.isDisabled()), '300 reps was rejected');
    for (const invalid of ['-1', '301', '1.5']) {
      await input.fill(invalid);
      assert(await confirm.isDisabled(), `${invalid} reps enabled Confirm`);
      await page.getByText('Enter a whole number from 0 to 300.', { exact: true }).waitFor();
    }
    await input.fill('');
    assert((await input.inputValue()) === '' && (await confirm.isDisabled()), 'Blank rep entry became zero');
    assertFits(await dimensions(page), `Fitness confirm ${viewport.width}x${viewport.height}`);

    await input.fill('300');
    await confirm.click();
    await page.getByRole('heading', { name: 'Rest', exact: true }).waitFor();
    await page.getByRole('button', { name: 'Start next event', exact: true }).click();
    await page.getByRole('heading', { name: 'Sit-ups', exact: true }).waitFor();
    await page.getByRole('button', { name: 'Start', exact: true }).click();
    await page.clock.runFor(10200);
    await page.getByText('Count your completed reps. Enter the total when time ends.', { exact: true }).waitFor();
    assert((await page.getByText(/tap each rep|undo/i).count()) === 0, 'Active Sit-up phase still has tap or Undo UI');
    const situpClock = page.locator('.pt-clock');
    await situpClock.waitFor();
    assert((await situpClock.innerText()).trim() === '2:00', `Sit-up timer missing: ${await situpClock.innerText()}`);
    assertFits(await dimensions(page), `Fitness Sit-up active ${viewport.width}x${viewport.height}`);
    assertClean(observed, `Fitness Test ${viewport.width}x${viewport.height}`);
    return {
      getReadyOrder: readyExpected,
      getReadyEvents: readyEvents,
      finishOrder: finishExpected,
      finishEvents,
      blankDisabled: true,
      accepted: [0, 300],
      rejected: [-1, 301, 1.5],
      tapControls: 0,
      situpActive: true,
      fits: true,
    };
  } finally {
    await context.close();
  }
}

async function checkInterval(browser, viewport) {
  const first = await newPage(browser, viewport, { docs: settingsDocs(), active: intervalSession(326) });
  let completedEvents;
  try {
    await first.page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await first.page.getByText('SPRINT', { exact: true }).waitFor();
    await first.page.clock.runFor(100);
    await clearMedia(first.page);
    await first.page.clock.runFor(4300);
    completedEvents = await mediaEvents(first.page);
    const expected = ['number-03', 'number-02', 'number-01', 'rest-easy'];
    assertOrdered(completedEvents, expected, 'Interval transition');
    assertFits(await dimensions(first.page), `Interval ${viewport.width}x${viewport.height}`);
    assertClean(first.observed, `Interval ${viewport.width}x${viewport.height}`);
  } finally {
    await first.context.close();
  }

  const second = await newPage(browser, viewport, { docs: settingsDocs(), active: intervalSession(416) });
  try {
    await second.page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await second.page.getByText('REST', { exact: true }).waitFor();
    await second.page.clock.runFor(100);
    await clearMedia(second.page);
    await second.page.clock.runFor(1100);
    await second.page.getByRole('button', { name: 'Skip part', exact: true }).click();
    await second.page.clock.runFor(200);
    const skipped = await mediaEvents(second.page);
    assert(skipped.some((event) => event.type === 'pause' && event.cue === 'number-03'), `Skip did not cancel interval countdown: ${JSON.stringify(skipped)}`);
    assert(!skipped.some((event) => event.type === 'play' && event.cue === 'number-02'), `Interval countdown continued after skip: ${JSON.stringify(skipped)}`);
    assertFits(await dimensions(second.page), `Interval skip ${viewport.width}x${viewport.height}`);
    assertClean(second.observed, `Interval skip ${viewport.width}x${viewport.height}`);
    return {
      order: ['number-03', 'number-02', 'number-01', 'rest-easy'],
      events: completedEvents,
      skipEvents: skipped,
      fits: true,
    };
  } finally {
    await second.context.close();
  }
}

function testState(over) {
  return { ...fitnessState(), ...over };
}

async function clockBox(page, selector) {
  return page.evaluate((sel) => {
    const el = document.querySelector(sel);
    const r = el.getBoundingClientRect();
    return {
      text: el.textContent.trim(),
      left: Math.round(r.left * 10) / 10,
      right: Math.round(r.right * 10) / 10,
      width: Math.round(r.width * 10) / 10,
      fontSize: parseFloat(getComputedStyle(el).fontSize),
      textWidth: (() => {
        const range = document.createRange();
        range.selectNodeContents(el);
        return Math.round(range.getBoundingClientRect().width * 10) / 10;
      })(),
      viewport: innerWidth,
    };
  }, selector);
}

function assertClockInside(box, label) {
  assert(box.left >= 0 && box.right <= box.viewport && box.textWidth <= box.viewport, `${label} clock outside viewport: ${JSON.stringify(box)}`);
}

async function settleIntro(page) {
  for (let i = 0; i < 40 && (await page.locator('.intro').count()) > 0; i++) await page.clock.runFor(250);
  assert((await page.locator('.intro').count()) === 0, 'Intro overlay never cleared');
}

async function checkClocksAndTime(browser, viewport) {
  const out = {};
  const w = viewport.width;
  const shots = '/tmp/gv-e2e';
  await mkdir(shots, { recursive: true });

  // 10:00 rest, 2:00 event and get-ready number.
  for (const [name, state, selector] of [
    ['rest', testState({ step: 'rest1', phase: 'ready', phaseStart: CLOCK_MS, restStart: CLOCK_MS, pushups: 40 }), '.pt-clock.big'],
    ['event', testState({ phase: 'active', phaseStart: CLOCK_MS - 1000 }), '.pt-clock'],
    ['getready', testState({ phase: 'getready', phaseStart: CLOCK_MS - 1000 }), '.pt-clock.big'],
  ]) {
    const { context, page, observed } = await newPage(browser, viewport, { docs: settingsDocs(), active: null, testState: state });
    try {
      await page.goto(BASE_URL, { waitUntil: 'networkidle' });
      await page.locator(selector).waitFor();
      await page.clock.runFor(300);
      const box = await clockBox(page, selector);
      assertClockInside(box, `${name} ${w}`);
      assertNoHorizontalOverflow(await dimensions(page), `${name} ${w}`);
      if (name === 'rest') {
        assert(box.text === '10:00' || box.text === '9:59', `Rest clock text ${box.text}`);
        await settleIntro(page);
        await page.screenshot({ path: `${shots}/t81-rest-${w}.png` });
      }
      assertClean(observed, `${name} clock ${w}`);
      out[name] = box;
    } finally {
      await context.close();
    }
  }

  // GPS run clock at 59:59.
  {
    const state = testState({ step: 'run', phase: 'ready', run: { mode: 'gps', startedAt: CLOCK_MS - 3560000 }, pushups: 40, situps: 40 });
    const { context, page, observed } = await newPage(browser, viewport, { docs: settingsDocs(), active: null, testState: state });
    try {
      await page.goto(BASE_URL, { waitUntil: 'networkidle' });
      await page.locator('.pt-clock.big').waitFor();
      await page.clock.runFor(500);
      const box = await clockBox(page, '.pt-clock.big');
      assert(/^59:\d\d$/.test(box.text), `Run clock text ${box.text}`);
      assertClockInside(box, `run ${w}`);
      assertNoHorizontalOverflow(await dimensions(page), `run ${w}`);
      await settleIntro(page);
      await page.screenshot({ path: `${shots}/t81-time-${w}.png` });
      assertClean(observed, `run clock ${w}`);
      out.run = box;
    } finally {
      await context.close();
    }
  }

  // Other big clocks with their widest values, in their real containers.
  {
    const { context, page } = await newPage(browser, viewport, { docs: settingsDocs(), active: null });
    try {
      await page.goto(BASE_URL, { waitUntil: 'networkidle' });
      out.others = await page.evaluate(() => {
        const cases = [
          ['big-clock huge', '<div class="wiz-body" style="display:flex;flex-direction:column"><div class="big-clock huge">1:59:59</div></div>'],
          ['big-clock huge (open play)', '<div class="big-clock huge center">1:59:59</div>'],
          ['big-clock', '<div class="big-clock">1:59:59</div>'],
          ['run-time', '<div class="run"><div class="run-time">1:59:59</div></div>'],
          ['interval-left', '<div class="interval-left">10:00</div>'],
          ['yoga-clock', '<div class="yoga-clock">10:00</div>'],
          ['stretch-clock', '<div class="stretch-clock">0:30</div>'],
        ];
        const holder = document.createElement('div');
        holder.style.cssText = 'position:fixed;left:0;top:0;width:100vw;padding:0 16px;box-sizing:border-box;z-index:99999;background:#fff';
        document.body.appendChild(holder);
        const rows = [];
        for (const [name, html] of cases) {
          holder.innerHTML = html;
          const el = holder.querySelector('.big-clock, .run-time, .interval-left, .yoga-clock, .stretch-clock');
          const range = document.createRange();
          range.selectNodeContents(el);
          const r = range.getBoundingClientRect();
          rows.push({ name, fontSize: parseFloat(getComputedStyle(el).fontSize), textWidth: Math.round(r.width), right: Math.round(r.right), viewport: innerWidth });
        }
        holder.remove();
        return rows;
      });
      for (const row of out.others) assert(row.right <= row.viewport - 8, `${row.name} too wide at ${w}: ${JSON.stringify(row)}`);
    } finally {
      await context.close();
    }
  }

  // Manual 2-mile time with two fields.
  {
    const state = testState({ step: 'run', phase: 'ready', run: { mode: 'manual' }, pushups: 40, situps: 40 });
    const { context, page, observed } = await newPage(browser, viewport, { docs: settingsDocs(), active: null, testState: state });
    try {
      await page.goto(BASE_URL, { waitUntil: 'networkidle' });
      await page.getByRole('heading', { name: 'Your 2-mile time' }).waitFor();
      const minutes = page.getByLabel('Minutes', { exact: true });
      const seconds = page.getByLabel('Seconds', { exact: true });
      const save = page.getByRole('button', { name: 'Save time', exact: true });
      assert((await page.locator('.pt-time-colon').innerText()).trim() === ':', 'Visible colon missing');
      for (const input of [minutes, seconds]) {
        assert((await input.getAttribute('inputmode')) === 'numeric' && (await input.getAttribute('pattern')) === '[0-9]*', 'Time field is not a numeric pad field');
      }
      assert(await save.isDisabled(), 'Save enabled while blank');
      const boxes = await page.evaluate(() => [...document.querySelectorAll('.pt-time, .pt-time-colon')].map((e) => { const r = e.getBoundingClientRect(); return { l: Math.round(r.left), r: Math.round(r.right) }; }));
      assert(boxes.every((b) => b.l >= 0 && b.r <= innerWidthOf(viewport)), `Time row overflows: ${JSON.stringify(boxes)}`);
      assertNoHorizontalOverflow(await dimensions(page), `Manual time ${w}`);
      await minutes.fill('0');
      await seconds.fill('0');
      assert(await save.isDisabled(), '0:00 accepted');
      await minutes.fill('15');
      await seconds.fill('60');
      assert(await save.isDisabled(), '15:60 accepted');
      await minutes.fill('');
      await seconds.fill('');
      await minutes.pressSequentially('16');
      assert(await seconds.evaluate((el) => el === document.activeElement), 'Focus did not advance to Seconds');
      await seconds.pressSequentially('15');
      assert(!(await save.isDisabled()), '16:15 rejected');
      await settleIntro(page);
      if (w === 375) await page.screenshot({ path: `${shots}/t81-manual-${w}.png` });
      await save.click();
      await page.getByRole('heading', { name: 'Results', exact: true }).waitFor();
      const row = await page.locator('.pt-table tr', { hasText: '2-mile run' }).innerText();
      assert(/16:15/.test(row), `Results row missing 16:15: ${row}`);
      assertClean(observed, `Manual time ${w}`);
      out.manual = { savedRow: row.replace(/\s+/g, ' '), boxes };
    } finally {
      await context.close();
    }
  }
  return out;
}

function innerWidthOf(viewport) {
  return viewport.width;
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
      setup: await checkSetupMilestones(browser, viewport),
      timedStart: await checkTimedStart(browser, viewport),
      fitnessTest: await checkFitnessTest(browser, viewport),
      interval: await checkInterval(browser, viewport),
      clocksAndTime: await checkClocksAndTime(browser, viewport),
    });
  }
} finally {
  await browser.close();
}

console.log(JSON.stringify({ browser: 'Google Chrome via playwright-core', port: 5183, results }, null, 2));
