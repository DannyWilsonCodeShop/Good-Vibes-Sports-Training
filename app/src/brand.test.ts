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
