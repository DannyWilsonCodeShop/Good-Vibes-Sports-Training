import { duckAudio, unduckAudio, type AudioDuckToken } from './audio';
import { cueFile, type CueId } from './voiceManifest';

export type RecordedCoachStatus =
  | 'ended'
  | 'stopped'
  | 'idle'
  | 'superseded'
  | 'preloading'
  | 'unavailable'
  | 'load-failed'
  | 'play-failed';

export interface RecordedCoachResult {
  ok: boolean;
  status: RecordedCoachStatus;
  cue?: CueId;
  url?: string;
  error?: string;
}

export type RecordedCoachSequenceStatus = 'ended' | 'partial-failure' | 'stopped' | 'superseded' | 'unavailable';

export interface RecordedCoachSequenceResult {
  ok: boolean;
  status: RecordedCoachSequenceStatus;
  requested: readonly CueId[];
  played: readonly CueId[];
  failures: readonly RecordedCoachResult[];
}

export interface PlaySequenceOptions {
  /** Continue with the next recorded clip after a missing/failed clip. Defaults to true. */
  continueOnError?: boolean;
  /** Warm one clip after this sequence. Used by the single-cue compatibility API. */
  next?: CueId;
}

interface ClipPlayback {
  cue: CueId;
  token: number;
  audio: HTMLAudioElement;
  settled: boolean;
  resolve: (result: RecordedCoachResult) => void;
  onEnded: () => void;
  onError: () => void;
}

interface PreloadedCue {
  cue: CueId;
  audio: HTMLAudioElement;
  onError: () => void;
}

let generation = 0;
let activeSequence: number | null = null;
let currentClip: ClipPlayback | null = null;
let preloaded: PreloadedCue | null = null;
const cancellationReasons = new Map<number, 'stopped' | 'superseded'>();

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function abortAudio(audio: HTMLAudioElement): void {
  try {
    audio.pause();
    audio.currentTime = 0;
    audio.removeAttribute('src');
    audio.load();
  } catch {
    // Playback is optional and cleanup must never reach the UI as an exception.
  }
}

function discardPreload(): void {
  const pending = preloaded;
  preloaded = null;
  if (!pending) return;
  pending.audio.removeEventListener('error', pending.onError);
  abortAudio(pending.audio);
}

function takePreload(id: CueId): HTMLAudioElement | null {
  if (preloaded?.cue !== id) {
    discardPreload();
    return null;
  }
  const ready = preloaded;
  preloaded = null;
  ready.audio.removeEventListener('error', ready.onError);
  return ready.audio;
}

function finishClip(playback: ClipPlayback, status: RecordedCoachStatus, ok = false, error?: string): void {
  if (playback.settled) return;
  playback.settled = true;
  playback.audio.removeEventListener('ended', playback.onEnded);
  playback.audio.removeEventListener('error', playback.onError);
  if (currentClip === playback) currentClip = null;
  if (status !== 'ended') abortAudio(playback.audio);
  playback.resolve({ ok, status, cue: playback.cue, url: cueFile(playback.cue), ...(error ? { error } : {}) });
}

function cancelCurrent(status: 'stopped' | 'superseded'): void {
  if (currentClip) finishClip(currentClip, status);
}

function cancelActiveSequence(status: 'stopped' | 'superseded'): boolean {
  const active = activeSequence;
  if (active === null) return false;
  cancellationReasons.set(active, status);
  activeSequence = null;
  cancelCurrent(status);
  return true;
}

function sequenceCancellation(token: number): 'stopped' | 'superseded' {
  return cancellationReasons.get(token) ?? 'superseded';
}

/**
 * Load one explicitly named next cue. Importing the module never calls this, and replacing a preload
 * discards the old one, so no more than one next clip can be warm.
 */
export function preloadCue(id: CueId): RecordedCoachResult {
  discardPreload();
  const url = cueFile(id);
  if (typeof Audio === 'undefined') return { ok: false, status: 'unavailable', cue: id, url };
  try {
    const audio = new Audio();
    audio.preload = 'auto';
    audio.src = url;
    const pending: PreloadedCue = {
      cue: id,
      audio,
      onError: () => {
        if (preloaded === pending) discardPreload();
      },
    };
    preloaded = pending;
    audio.addEventListener('error', pending.onError);
    audio.load();
    return { ok: true, status: 'preloading', cue: id, url };
  } catch (error) {
    discardPreload();
    return { ok: false, status: 'load-failed', cue: id, url, error: errorText(error) };
  }
}

function playClip(id: CueId, next: CueId | undefined, token: number): Promise<RecordedCoachResult> {
  const url = cueFile(id);
  if (token !== generation || activeSequence !== token) {
    return Promise.resolve({ ok: false, status: sequenceCancellation(token), cue: id, url });
  }
  if (typeof Audio === 'undefined') return Promise.resolve({ ok: false, status: 'unavailable', cue: id, url });

  let audio: HTMLAudioElement;
  let alreadyLoaded = false;
  try {
    const warmed = takePreload(id);
    audio = warmed ?? new Audio();
    alreadyLoaded = warmed !== null;
    audio.preload = 'none';
    audio.src = url;
  } catch (error) {
    return Promise.resolve({ ok: false, status: 'load-failed', cue: id, url, error: errorText(error) });
  }

  let resolveResult: (result: RecordedCoachResult) => void = () => {};
  const completion = new Promise<RecordedCoachResult>((resolve) => {
    resolveResult = resolve;
  });
  const playback: ClipPlayback = {
    cue: id,
    token,
    audio,
    settled: false,
    resolve: resolveResult,
    onEnded: () => finishClip(playback, 'ended', true),
    onError: () => finishClip(playback, 'load-failed', false, 'The recorded cue could not be loaded or decoded.'),
  };
  currentClip = playback;
  audio.addEventListener('ended', playback.onEnded);
  audio.addEventListener('error', playback.onError);

  try {
    if (!alreadyLoaded) audio.load();
    if (next) preloadCue(next);
  } catch (error) {
    finishClip(playback, 'load-failed', false, errorText(error));
    return completion;
  }

  void audio.play().catch((error) => {
    if (currentClip === playback && playback.token === generation && !playback.settled) {
      finishClip(playback, 'play-failed', false, errorText(error));
    }
  });
  return completion;
}

/**
 * Play clips in order with one current element and at most one next preload. A newer cue or Stop invalidates
 * the entire generation. Missing clips are reported and skipped by default. Ducking spans the full sequence.
 */
export async function playSequence(ids: readonly CueId[], options: PlaySequenceOptions = {}): Promise<RecordedCoachSequenceResult> {
  cancelActiveSequence('superseded');
  const token = ++generation;
  activeSequence = token;
  const requested = [...ids];
  const played: CueId[] = [];
  const failures: RecordedCoachResult[] = [];

  if (typeof Audio === 'undefined') {
    discardPreload();
    if (activeSequence === token) activeSequence = null;
    return {
      ok: false,
      status: 'unavailable',
      requested,
      played,
      failures: requested.map((cue) => ({ ok: false, status: 'unavailable', cue, url: cueFile(cue) })),
    };
  }

  if (requested.length === 0) {
    discardPreload();
    if (activeSequence === token) activeSequence = null;
    return { ok: true, status: 'ended', requested, played, failures };
  }

  let duckToken: AudioDuckToken = null;
  try {
    duckToken = await duckAudio();
    if (token !== generation || activeSequence !== token) {
      return { ok: false, status: sequenceCancellation(token), requested, played, failures };
    }
    for (let index = 0; index < requested.length; index++) {
      const cue = requested[index];
      const next = requested[index + 1] ?? options.next;
      const result = await playClip(cue, next, token);
      if (result.status === 'stopped' || result.status === 'superseded') {
        return { ok: false, status: result.status, requested, played, failures };
      }
      if (result.ok) played.push(cue);
      else {
        failures.push(result);
        if (options.continueOnError === false) break;
      }
      if (token !== generation || activeSequence !== token) {
        return { ok: false, status: sequenceCancellation(token), requested, played, failures };
      }
    }
    return failures.length
      ? { ok: false, status: 'partial-failure', requested, played, failures }
      : { ok: true, status: 'ended', requested, played, failures };
  } catch (error) {
    failures.push({ ok: false, status: 'play-failed', error: errorText(error) });
    return { ok: false, status: 'partial-failure', requested, played, failures };
  } finally {
    if (activeSequence === token) {
      activeSequence = null;
      if (!options.next) discardPreload();
    }
    cancellationReasons.delete(token);
    unduckAudio(duckToken);
  }
}

/** Flush the previous sequence and play one cue. */
export async function playCue(id: CueId, options: { next?: CueId } = {}): Promise<RecordedCoachResult> {
  const result = await playSequence([id], options);
  if (result.ok) return { ok: true, status: 'ended', cue: id, url: cueFile(id) };
  if (result.status === 'stopped' || result.status === 'superseded' || result.status === 'unavailable') {
    return { ok: false, status: result.status, cue: id, url: cueFile(id) };
  }
  return result.failures[0] ?? { ok: false, status: 'play-failed', cue: id, url: cueFile(id), error: 'Recorded playback failed.' };
}

/** Stop the current clip, discard its preload, and invalidate the complete sequence. */
export function stopRecordedCoach(): RecordedCoachResult {
  const wasActive = cancelActiveSequence('stopped');
  generation++;
  discardPreload();
  return { ok: true, status: wasActive ? 'stopped' : 'idle' };
}
