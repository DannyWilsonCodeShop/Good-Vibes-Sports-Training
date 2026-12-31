// Requirement 8.2-8.5: the auth track is local and decorative, and the form remains labelled.
import { describe, expect, it } from 'vitest';
import { readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const APP = join(HERE, '..', '..');
const source = readFileSync(join(HERE, 'AuthScreen.tsx'), 'utf8');
const styles = readFileSync(join(APP, 'src', 'styles.css'), 'utf8');
const svgPath = join(APP, 'public', 'login-track.svg');
const svg = readFileSync(svgPath, 'utf8');

describe('AuthScreen race-track presentation', () => {
  it('bundles a small static portrait SVG in the Fresh palette', () => {
    expect(svg).toMatch(/<svg[^>]*width="390"[^>]*height="844"[^>]*viewBox="0 0 390 844"[^>]*preserveAspectRatio="xMidYMid slice"/);
    expect(svg).toContain('#FFFFFF');
    expect(svg).toContain('#1E293B');
    expect(svg).toContain('#E7F7F5');
    expect(svg).toContain('#FF7A59');
    expect(svg).not.toMatch(/<(?:animate|image|script|text)\b|\b(?:href|src)=|\burl\s*\(/i);
    expect(statSync(svgPath).size).toBeLessThan(4_096);
  });

  it('marks the background decorative and keeps the wordmark as the only meaningful image', () => {
    const markup = source.replace(/\s+/g, ' ');
    expect(markup).toContain('<img className="auth-track" src="/login-track.svg" alt="" aria-hidden="true"');
    expect(markup).toContain('<img className="auth-wordmark" src="/logo.png" alt="Starting Line" />');
    expect(source).not.toContain('/track-mark');
    expect(source.match(/className="auth-card"/g)).toHaveLength(1);
    expect(source).toContain('aria-labelledby="auth-title"');
  });

  it('retains visible labels and announces auth feedback', () => {
    for (const label of ['First name', 'Last name', 'Email', 'Code from your email', 'Password', 'New password']) {
      expect(source, label).toContain(label);
    }
    expect(source).toContain('role="status"');
    expect(source).toContain('role="alert"');
    expect(source).toContain('aria-busy={busy}');
  });

  it('covers and clips the viewport while keeping the card readable', () => {
    expect(styles).toMatch(/main\.auth-shell\s*\{[^}]*height:\s*100dvh;[^}]*overflow:\s*hidden;/s);
    expect(styles).toMatch(/\.auth-track\s*\{[^}]*object-fit:\s*cover;[^}]*object-position:\s*center bottom;/s);
    expect(styles).toMatch(/\.auth-card\s*\{[^}]*background:\s*var\(--bar\);/s);
    expect(styles).toMatch(/\.auth-form \.field input\s*\{[^}]*border-color:\s*var\(--border\);[^}]*background:\s*var\(--card\);/s);
  });
});
