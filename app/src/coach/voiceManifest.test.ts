import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BASKETBALL_CUE_IDS,
  CALISTHENICS_CUE_IDS,
  CUE_IDS,
  CUE_SCRIPTS,
  INTENTIONALLY_PREVIEW_ONLY_CUES,
  RECORDED_COACH_BATCH_1,
  RECORDED_COACH_READY,
  RUNNING_TEST_CUE_IDS,
  STRENGTH_PLYO_CUE_IDS,
  STRETCH_CUE_IDS,
  VOICE_BATCHES,
  YOGA_CUE_IDS,
  cueFile,
} from './voiceManifest';

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = resolve(HERE, '..');
const APP = resolve(SRC, '..');
const PUBLIC = join(APP, 'public');
const COACH_AUDIO = join(PUBLIC, 'audio', 'coach');

function filesBelow(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const files: string[] = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) files.push(...filesBelow(path));
    else files.push(path);
  }
  return files;
}

function productionSources(): string[] {
  return filesBelow(SRC).filter((file) => /\.tsx?$/.test(file) && !/\.test\./.test(file));
}

describe('complete recorded coach manifest', () => {
  it('declares seven exact batches and 312 unique typed cues with scripts', () => {
    expect(VOICE_BATCHES.map((batch) => batch.expectedCount)).toEqual([66, 12, 21, 50, 64, 41, 58]);
    for (const batch of VOICE_BATCHES) expect(batch.cueIds, batch.id).toHaveLength(batch.expectedCount);
    expect(CUE_IDS).toHaveLength(312);
    expect(new Set(CUE_IDS).size).toBe(312);
    expect(Object.keys(CUE_SCRIPTS).sort()).toEqual([...CUE_IDS].sort());
    for (const id of CUE_IDS) expect(CUE_SCRIPTS[id].trim(), id).not.toBe('');
    expect(RECORDED_COACH_BATCH_1.cueIds).toBe(VOICE_BATCHES[0].cueIds);
  });

  it('has exactly one public M4A at every stable batch URL and no extras', () => {
    const expected = CUE_IDS.map((id) => cueFile(id).slice(1)).sort();
    const actual = filesBelow(COACH_AUDIO)
      .filter((file) => extname(file).toLowerCase() === '.m4a')
      .map((file) => relative(PUBLIC, file).split(sep).join('/'))
      .sort();
    expect(actual).toEqual(expected);
    for (const url of CUE_IDS.map(cueFile)) expect(existsSync(join(PUBLIC, url.slice(1))), url).toBe(true);
  });

  it('ships no WAV or ZIP and keeps all M4A plus the report within 10 MiB', () => {
    const publicFiles = filesBelow(PUBLIC);
    expect(publicFiles.filter((file) => ['.wav', '.zip'].includes(extname(file).toLowerCase()))).toEqual([]);
    const reportPath = join(COACH_AUDIO, 'build-report.json');
    const report = JSON.parse(readFileSync(reportPath, 'utf8')) as {
      source: { count: number };
      output: { count: number; m4aBytes: number; reportBytes: number; totalBytesIncludingReport: number };
      batches: { count: number }[];
    };
    expect(report.source.count).toBe(312);
    expect(report.output.count).toBe(312);
    expect(report.batches.map((batch) => batch.count)).toEqual([66, 12, 21, 50, 64, 41, 58]);
    const shipped = filesBelow(COACH_AUDIO).reduce((total, file) => total + statSync(file).size, 0);
    expect(shipped).toBe(report.output.totalBytesIncludingReport);
    expect(report.output.m4aBytes + report.output.reportBytes).toBe(shipped);
    expect(shipped).toBeLessThanOrEqual(10 * 1024 * 1024);

    const coreBytes = filesBelow(join(COACH_AUDIO, 'core')).reduce((total, file) => total + statSync(file).size, 0);
    expect(coreBytes).toBeLessThanOrEqual(RECORDED_COACH_BATCH_1.assetBudgetBytes);
  });

  it('has zero generated-speech APIs and zero arbitrary string speech callsites in production', () => {
    const forbidden = /@capacitor-community\/text-to-speech|\bspeechSynthesis\b|\bSpeechSynthesisUtterance\b|\bTextToSpeech\b|(?<![\w.])(?:speak|say|stopSpeaking|setVoice)\s*\(|\.say\s*\(/g;
    const violations: string[] = [];
    for (const file of productionSources()) {
      const text = readFileSync(file, 'utf8');
      for (const match of text.matchAll(forbidden)) {
        const line = text.slice(0, match.index ?? 0).split(/\r?\n/).length;
        violations.push(`${relative(APP, file).split(sep).join('/')}:${line}: ${match[0]}`);
      }
    }
    expect(violations).toEqual([]);
    expect(RECORDED_COACH_READY).toBe(true);
  });

  it('references every shipped cue in production mapping or documents it as preview-only', () => {
    const used = new Set<string>([
      ...RUNNING_TEST_CUE_IDS,
      ...STRETCH_CUE_IDS,
      ...YOGA_CUE_IDS,
      ...STRENGTH_PLYO_CUE_IDS,
      ...CALISTHENICS_CUE_IDS,
      ...BASKETBALL_CUE_IDS,
    ]);
    for (const file of productionSources().filter((path) => !path.endsWith('/coach/voiceManifest.ts'))) {
      const text = readFileSync(file, 'utf8');
      for (const match of text.matchAll(/(['"])([^'"\n]+)\1/g)) {
        if ((CUE_IDS as readonly string[]).includes(match[2])) used.add(match[2]);
      }
    }
    const intentional = new Set<string>(INTENTIONALLY_PREVIEW_ONLY_CUES);
    const unexplained = CUE_IDS.filter((id) => !used.has(id) && !intentional.has(id));
    expect(unexplained).toEqual([]);
  });

  it('keeps sign-in, Home, and the eight-step Setup free of recorded-audio startup references', () => {
    for (const filename of ['screens/AuthScreen.tsx', 'screens/HomeTrack.tsx', 'screens/Setup.tsx']) {
      const source = readFileSync(join(SRC, filename), 'utf8');
      expect(source, filename).not.toContain('/audio/coach/');
      expect(source, filename).not.toContain('recordedAudio');
      expect(source, filename).not.toContain('playCue(');
      expect(source, filename).not.toContain('playSequence(');
    }
  });
});
