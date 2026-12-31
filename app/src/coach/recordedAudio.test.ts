import { afterEach, describe, expect, it, vi } from 'vitest';

class MockAudio {
  static instances: MockAudio[] = [];
  static playedSources: string[] = [];
  static events: string[] = [];
  static playFactory: (audio: MockAudio) => Promise<void> = () => Promise.resolve();

  preload = '';
  src = '';
  currentTime = 0;
  loadCalls = 0;
  pauseCalls = 0;
  playCalls = 0;
  private readonly listeners = new Map<string, Set<EventListener>>();

  constructor() {
    MockAudio.instances.push(this);
  }

  load(): void {
    this.loadCalls++;
  }

  pause(): void {
    this.pauseCalls++;
    MockAudio.events.push(`pause:${this.src}`);
  }

  play(): Promise<void> {
    this.playCalls++;
    MockAudio.playedSources.push(this.src);
    MockAudio.events.push(`play:${this.src}`);
    return MockAudio.playFactory(this);
  }

  removeAttribute(name: string): void {
    if (name === 'src') this.src = '';
  }

  addEventListener(type: string, listener: EventListenerOrEventListenerObject): void {
    const callback = typeof listener === 'function' ? listener : listener.handleEvent.bind(listener);
    const callbacks = this.listeners.get(type) ?? new Set<EventListener>();
    callbacks.add(callback);
    this.listeners.set(type, callbacks);
  }

  removeEventListener(type: string, listener: EventListenerOrEventListenerObject): void {
    const callback = typeof listener === 'function' ? listener : listener.handleEvent.bind(listener);
    this.listeners.get(type)?.delete(callback);
  }

  emit(type: 'ended' | 'error'): void {
    MockAudio.events.push(`${type}:${this.src}`);
    for (const listener of [...(this.listeners.get(type) ?? [])]) listener({ type } as Event);
  }

  static reset(): void {
    MockAudio.instances = [];
    MockAudio.playedSources = [];
    MockAudio.events = [];
    MockAudio.playFactory = () => Promise.resolve();
  }
}

async function flushPromises(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

async function loadPlayer(duckImplementation?: () => Promise<number | null>) {
  vi.resetModules();
  MockAudio.reset();
  vi.stubGlobal('Audio', MockAudio as unknown as typeof Audio);
  let token = 0;
  const duckAudio = vi.fn(duckImplementation ?? (async () => ++token));
  const unduckAudio = vi.fn();
  vi.doMock('./audio', () => ({ duckAudio, unduckAudio }));
  const player = await import('./recordedAudio');
  return { player, duckAudio, unduckAudio };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.doUnmock('./audio');
  vi.resetModules();
});

describe('recorded coach sequence player', () => {
  it('plays in order and keeps only the current clip plus one next preload', async () => {
    const { player } = await loadPlayer();
    const result = player.playSequence(['get-ready', 'go', 'done']);
    await flushPromises();

    expect(MockAudio.instances).toHaveLength(2);
    expect(MockAudio.instances.map((audio) => audio.src)).toEqual([
      '/audio/coach/core/get-ready.m4a',
      '/audio/coach/core/go.m4a',
    ]);
    expect(MockAudio.instances.filter((audio) => audio.preload === 'auto')).toHaveLength(1);

    MockAudio.instances[0].emit('ended');
    await flushPromises();
    expect(MockAudio.playedSources.slice(0, 2)).toEqual([
      '/audio/coach/core/get-ready.m4a',
      '/audio/coach/core/go.m4a',
    ]);
    expect(MockAudio.instances).toHaveLength(3);
    expect(MockAudio.instances.filter((audio) => audio.preload === 'auto')).toHaveLength(1);

    MockAudio.instances[1].emit('ended');
    await flushPromises();
    expect(MockAudio.playedSources).toEqual([
      '/audio/coach/core/get-ready.m4a',
      '/audio/coach/core/go.m4a',
      '/audio/coach/core/done.m4a',
    ]);
    expect(MockAudio.instances.filter((audio) => audio.preload === 'auto')).toHaveLength(0);
    MockAudio.instances[2].emit('ended');
    await expect(result).resolves.toMatchObject({ ok: true, status: 'ended', played: ['get-ready', 'go', 'done'] });
  });

  it('keeps protected start, interval, and test-finish members ordered through number 1', async () => {
    const { player } = await loadPlayer();
    const { FITNESS_EVENT_COUNTDOWN_SEQUENCE, START_COUNTDOWN_SEQUENCE, intervalTransitionSequence } = await import('./cues');
    const cases = [
      { sequence: START_COUNTDOWN_SEQUENCE, last: '/audio/coach/core/go.m4a' },
      { sequence: intervalTransitionSequence('rest'), last: '/audio/coach/running-test/rest-easy.m4a' },
      { sequence: FITNESS_EVENT_COUNTDOWN_SEQUENCE, last: '/audio/coach/core/stop.m4a' },
    ] as const;

    for (const testCase of cases) {
      MockAudio.reset();
      const result = player.playSequence(testCase.sequence);
      await flushPromises();
      for (let index = 0; index < testCase.sequence.length; index++) {
        MockAudio.instances[index].emit('ended');
        await flushPromises();
      }
      await expect(result).resolves.toMatchObject({ ok: true, status: 'ended', played: [...testCase.sequence] });
      const oneEnded = MockAudio.events.indexOf('ended:/audio/coach/core/number-01.m4a');
      const lastStarted = MockAudio.events.indexOf(`play:${testCase.last}`);
      expect(oneEnded).toBeGreaterThanOrEqual(0);
      expect(lastStarted).toBeGreaterThan(oneEnded);
      expect(MockAudio.instances.every((audio) => audio.pauseCalls === 0)).toBe(true);
    }
  });

  it('lets a three-second visual clock win while a one-second number 1 still finishes before Go', async () => {
    vi.useFakeTimers();
    const { player } = await loadPlayer();
    const { START_COUNTDOWN_SEQUENCE } = await import('./cues');
    MockAudio.playFactory = (audio) => {
      setTimeout(() => audio.emit('ended'), 1000);
      return Promise.resolve();
    };

    const result = player.playSequence(START_COUNTDOWN_SEQUENCE);
    setTimeout(() => MockAudio.events.push('visual:go'), 3000);
    await flushPromises();
    await vi.advanceTimersByTimeAsync(3000);

    const visualGo = MockAudio.events.indexOf('visual:go');
    const oneEnded = MockAudio.events.indexOf('ended:/audio/coach/core/number-01.m4a');
    const recordedGo = MockAudio.events.indexOf('play:/audio/coach/core/go.m4a');
    expect(visualGo).toBeGreaterThanOrEqual(0);
    expect(oneEnded).toBeGreaterThanOrEqual(visualGo);
    expect(recordedGo).toBeGreaterThan(oneEnded);
    expect(MockAudio.instances.slice(0, 3).every((audio) => audio.pauseCalls === 0)).toBe(true);

    await vi.advanceTimersByTimeAsync(1000);
    await expect(result).resolves.toMatchObject({ ok: true, status: 'ended' });
  });

  it('a newer play cancels the complete older sequence without overlap', async () => {
    const { player } = await loadPlayer();
    const oldResult = player.playSequence(['get-ready', 'go']);
    await flushPromises();
    const oldAudio = MockAudio.instances[0];

    const newResult = player.playCue('done');
    await expect(oldResult).resolves.toMatchObject({ ok: false, status: 'superseded' });
    expect(oldAudio.pauseCalls).toBeGreaterThan(0);
    await flushPromises();
    const current = MockAudio.instances.at(-1)!;
    current.emit('ended');
    await expect(newResult).resolves.toMatchObject({ ok: true, status: 'ended', cue: 'done' });
  });

  it('stop pauses the current member and prevents the queued member from starting', async () => {
    const { player } = await loadPlayer();
    const result = player.playSequence(['number-03', 'number-02', 'number-01', 'go']);
    await flushPromises();
    const current = MockAudio.instances[0];
    expect(player.stopRecordedCoach()).toMatchObject({ status: 'stopped' });
    await expect(result).resolves.toMatchObject({ ok: false, status: 'stopped' });
    expect(current.pauseCalls).toBeGreaterThan(0);
    expect(MockAudio.playedSources).toEqual(['/audio/coach/core/number-03.m4a']);
  });

  it('stop cancels a pending sequence and prevents a stale clip from starting', async () => {
    let releaseDuck: (token: number) => void = () => {};
    const pendingDuck = new Promise<number>((resolve) => {
      releaseDuck = resolve;
    });
    const { player, unduckAudio } = await loadPlayer(() => pendingDuck);
    const result = player.playSequence(['coach-sample', 'go']);
    expect(player.stopRecordedCoach()).toMatchObject({ ok: true, status: 'stopped' });

    releaseDuck(17);
    await flushPromises();
    await expect(result).resolves.toMatchObject({ ok: false, status: 'stopped' });
    expect(MockAudio.playedSources).toEqual([]);
    expect(unduckAudio).toHaveBeenCalledWith(17);
  });

  it('skips a missing middle cue and returns a structured partial failure', async () => {
    const { player } = await loadPlayer();
    const result = player.playSequence(['get-ready', 'go', 'done']);
    await flushPromises();
    MockAudio.instances[0].emit('ended');
    await flushPromises();
    MockAudio.instances[1].emit('error');
    await flushPromises();
    MockAudio.instances[2].emit('ended');

    await expect(result).resolves.toMatchObject({
      ok: false,
      status: 'partial-failure',
      played: ['get-ready', 'done'],
      failures: [{ ok: false, status: 'load-failed', cue: 'go' }],
    });
  });

  it('balances one duck and unduck across the full sequence and never calls generated speech', async () => {
    const speech = vi.fn();
    vi.stubGlobal('speechSynthesis', { speak: speech, cancel: vi.fn() });
    const { player, duckAudio, unduckAudio } = await loadPlayer();
    const result = player.playSequence(['rest-90', 'go']);
    await flushPromises();
    expect(duckAudio).toHaveBeenCalledTimes(1);
    MockAudio.instances[0].emit('ended');
    await flushPromises();
    MockAudio.instances[1].emit('ended');
    await expect(result).resolves.toMatchObject({ ok: true, status: 'ended' });
    expect(unduckAudio).toHaveBeenCalledTimes(1);
    expect(speech).not.toHaveBeenCalled();
  });

  it('exposes one lazy Settings preview cue without loading it', async () => {
    await loadPlayer();
    const { RECORDED_COACH_PREVIEW_CUE } = await import('./RecordedCoachPreview');
    expect(RECORDED_COACH_PREVIEW_CUE).toEqual({ id: 'coach-sample', label: 'Coach sample' });
    expect(MockAudio.instances).toHaveLength(0);
  });
});
