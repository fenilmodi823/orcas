import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const FILES = [
  'landing/LandingSequence.css',
  'ui/BottomSheet.css',
  'ui/CameraViews.css',
  'ui/EventsBlock.css',
  'ui/ObjectPanel.css',
  'ui/PassesTable.css',
  'ui/RelatedBlock.css',
  'ui/TimeTransport.css',
];

/** The selectors of each `@media (prefers-reduced-motion: reduce) { ... }` block. */
function mediaSelectors(css: string): string[] {
  const out: string[] = [];
  const re = /@media \(prefers-reduced-motion: reduce\)\s*\{([\s\S]*?\})\s*\}/g;
  for (const m of css.matchAll(re)) {
    for (const rule of (m[1] ?? '').matchAll(/([^{}]+)\{[^}]*\}/g)) {
      out.push(...(rule[1] ?? '').split(',').map((s) => s.trim()));
    }
  }
  return out;
}

describe('reduced motion follows the in-app choice (data-motion on <html>)', () => {
  it.each(FILES)('%s: every OS-media selector yields to data-motion="full", and data-motion="reduce" has a rule', (f) => {
    const css = readFileSync(resolve(process.cwd(), 'src', f), 'utf8').replace(/\r\n/g, '\n');
    const selectors = mediaSelectors(css);
    expect(selectors.length).toBeGreaterThan(0);
    for (const s of selectors) {
      expect(s.startsWith(":root:not([data-motion='full'])")).toBe(true);
      const paired = s.replace(":root:not([data-motion='full'])", ":root[data-motion='reduce']");
      expect(css, `${f}: missing paired reduce selector for ${s}`).toContain(paired);
    }
  });
});
