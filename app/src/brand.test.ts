// Requirement 16: no outside names in the App, the web page, the Lambdas, the CDK or the README.
import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const APP = resolve(HERE, '..');
const ROOT = resolve(APP, '..');

// Built from parts so this file does not contain the words it looks for.
const BANNED: RegExp[] = [
  new RegExp('\\b' + 'ar' + 'my' + '\\b', 'i'),
  new RegExp('fm ' + '7-22', 'i'),
  new RegExp('field ' + 'manual', 'i'),
  new RegExp('da ' + 'form', 'i'),
  new RegExp('\\b' + 'ap' + 'ft' + '\\b', 'i'),
  new RegExp('mili' + 'tary', 'i'),
  new RegExp('sol' + 'dier', 'i'),
  new RegExp('ym' + 'ca', 'i'),
  new RegExp('air ' + 'alert', 'i'),
];

const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'cdk.out']);
const BINARY = /\.(png|jpe?g|gif|webp|ico|icns|pdf|zip|mov|mp4|mp3|wav|woff2?|ttf|otf|svg)$/i;

function walk(dir: string, accept: (file: string) => boolean, out: string[] = []): string[] {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, accept, out);
    else if (!BINARY.test(name) && accept(p)) out.push(p);
  }
  return out;
}

function files(): string[] {
  const self = fileURLToPath(import.meta.url);
  const out: string[] = [];
  walk(join(APP, 'src'), (f) => f !== self, out);
  walk(join(APP, 'public'), (f) => /\.(html|json|txt|webmanifest)$/i.test(f), out);
  walk(join(ROOT, 'infra', 'lambda'), () => true, out);
  walk(join(ROOT, 'infra', 'lib'), () => true, out);
  for (const f of [join(APP, 'index.html'), join(APP, 'ios', 'App', 'App', 'Info.plist'), join(ROOT, 'README.md')]) {
    if (existsSync(f)) out.push(f);
  }
  return out;
}

// Requirement 1: the old product names must not appear in anything a person reads.
// Internal ids stay: the 'vybe.' storage keys, VybeTimer types, com.vybesports.app and the vybesports:// scheme.
// A name hit is the whole word (so vybesports and VybeTimer do not match) that is not part of a key such as vybe.x or vybe-${id}.
const OLD_NAME = new RegExp('(?<![\\w.\\-/])' + 'vy' + 'be' + '(?![\\w\\-/]|\\.\\w)', 'i');
const OLD_LONG_NAME = new RegExp('good ' + 'vibes', 'i');

function userText(f: string, text: string): string[] {
  const lines = text.split(/\r?\n/);
  if (/\.(tsx?)$/.test(f)) {
    return lines.map((l) => {
      const t = l.trim();
      if (t.startsWith('//') || t.startsWith('/*') || t.startsWith('*')) return '';
      return l.replace(/\s\/\/\s.*$/, '');
    });
  }
  if (/\.swift$/.test(f)) {
    // Only the quoted strings, so type names and comments do not count.
    return lines.map((l) => (l.trim().startsWith('//') ? '' : (l.match(/"(?:[^"\\]|\\.)*"/g) ?? []).join(' ')));
  }
  return lines;
}

function namedFiles(): string[] {
  const out = files();
  walk(join(APP, 'ios', 'App', 'App'), (f) => f.endsWith('.swift'), out);
  walk(join(APP, 'ios', 'App', 'VybeTimer'), (f) => f.endsWith('.swift'), out);
  const self = fileURLToPath(import.meta.url);
  return out.filter((f) => f !== self);
}

describe('brand: old product names', () => {
  it('finds no old product name in user-facing text', () => {
    const hits: string[] = [];
    for (const f of namedFiles()) {
      const text = readFileSync(f, 'utf8');
      userText(f, text).forEach((line, i) => {
        if (OLD_NAME.test(line) || OLD_LONG_NAME.test(line)) hits.push(`${relative(ROOT, f).split(sep).join('/')}:${i + 1}: ${line.trim().slice(0, 120)}`);
      });
    }
    expect(hits, `Old names found:\n${hits.join('\n')}`).toEqual([]);
  });

  it('ignores internal ids but catches names', () => {
    for (const ok of ["'vybe.key'", 'vybe-${id}', 'com.vybesports.app', 'vybesports://x', 'VybeTimerAttributes']) expect(OLD_NAME.test(ok), ok).toBe(false);
    for (const bad of ['Open VYBE now', 'Settings > Vybe > Photos', 'VYBE.']) expect(OLD_NAME.test(bad), bad).toBe(true);
  });

  it('shows the new name in the app, the page title and the manifest', () => {
    expect(readFileSync(join(APP, 'index.html'), 'utf8')).toContain('<title>Starting Line</title>');
    expect(JSON.parse(readFileSync(join(APP, 'public', 'manifest.webmanifest'), 'utf8')).short_name).toBe('Starting Line');
    expect(readFileSync(join(APP, 'ios', 'App', 'App', 'Info.plist'), 'utf8')).toMatch(/CFBundleDisplayName<\/key>\s*<string>Starting Line</);
  });
});

describe('brand: no outside names', () => {
  it('scans the expected places', () => {
    expect(files().length).toBeGreaterThan(50);
  });

  it('finds no banned words in the App, web page, Lambdas, CDK or README', () => {
    const hits: string[] = [];
    for (const f of files()) {
      const lines = readFileSync(f, 'utf8').split(/\r?\n/);
      lines.forEach((line, i) => {
        if (BANNED.some((re) => re.test(line))) hits.push(`${relative(ROOT, f).split(sep).join('/')}:${i + 1}: ${line.trim().slice(0, 120)}`);
      });
    }
    expect(hits, `Banned words found:\n${hits.join('\n')}`).toEqual([]);
  });
});
