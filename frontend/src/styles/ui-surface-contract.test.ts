import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC_DIR = resolve(process.cwd(), 'src');
const TOKENS_PATH = join(SRC_DIR, 'styles', 'tokens.css');

const RUNTIME_CSS_VARS = new Set([
  '--dash',
  '--dot-delay',
  '--status-live-w',
  '--centre-h',
  '--status-max-h',
  '--drag-y',
  '--filter-chip-colour',
  '--readout-chars',
  '--glass-surface-shadow',
]);

function collectFiles(dir: string, match: (fullPath: string) => boolean): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) return collectFiles(full, match);
    return match(full) ? [full] : [];
  });
}

const collectCssFiles = (dir: string) => collectFiles(dir, (p) => p.endsWith('.css'));
const collectTsFiles = (dir: string) =>
  collectFiles(dir, (p) => /\.tsx?$/.test(p) && !/\.test\.tsx?$/.test(p));

const HOTSPOT_FILES = [
  'simulation/SimulationView.tsx',
  'renderer/live/LiveScene.tsx',
  'renderer/solar/moon-bodies.ts',
  'ui/ManeuverSandbox.tsx',
  'renderer/sky/StarSky.tsx',
] as const;

function readNormalized(filePath: string): string {
  return readFileSync(filePath, 'utf8').replace(/\r\n/g, '\n');
}

function stripComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

function extractDefinedVars(css: string): Set<string> {
  const vars = new Set<string>();
  const re = /(?:^|[{;\s])(--[a-zA-Z0-9_-]+)\s*:/gm;
  for (const m of css.matchAll(re)) vars.add(m[1]);
  return vars;
}

function extractRuleBlock(css: string, selector: string): string {
  const idx = css.indexOf(`${selector} {`);
  if (idx < 0) return '';
  const end = css.indexOf('}', idx);
  return end < 0 ? css.slice(idx) : css.slice(idx, end + 1);
}

function lineCount(content: string): number {
  const trimmed = content.endsWith('\n') ? content.slice(0, -1) : content;
  return trimmed.length === 0 ? 0 : trimmed.split('\n').length;
}

const cssFiles = collectCssFiles(SRC_DIR);
const tsFiles = collectTsFiles(SRC_DIR);
const tokenVars = extractDefinedVars(stripComments(readNormalized(TOKENS_PATH)));

describe('cross-site UI surface and geometry contract (Design.md §14)', () => {
  it('defines every var(--...) in tokens.css, the same stylesheet, or RUNTIME_CSS_VARS', () => {
    const violations: string[] = [];
    for (const file of cssFiles) {
      const clean = stripComments(readNormalized(file));
      const localVars = extractDefinedVars(clean);
      for (const m of clean.matchAll(/var\(\s*(--[a-zA-Z0-9_-]+)/g)) {
        const name = m[1];
        if (!tokenVars.has(name) && !localVars.has(name) && !RUNTIME_CSS_VARS.has(name)) {
          violations.push(`${relative(SRC_DIR, file)}: undefined ${name}`);
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it('forbids raw colour literals (#hex, rgb(), hsl()) outside tokens.css', () => {
    const violations: string[] = [];
    const colourRe = /#[0-9a-fA-F]{3,8}\b|\brgba?\s*\(|\bhsla?\s*\(/;
    for (const file of cssFiles) {
      if (file === TOKENS_PATH) continue;
      const lines = stripComments(readNormalized(file)).split('\n');
      for (let i = 0; i < lines.length; i++) {
        if (colourRe.test(lines[i])) {
          violations.push(`${relative(SRC_DIR, file)}:${i + 1}: ${lines[i].trim()}`);
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it('uses var(--glass-blur) on every non-fallback backdrop-filter declaration', () => {
    const violations: string[] = [];
    for (const file of cssFiles) {
      const lines = stripComments(readNormalized(file)).split('\n');
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!/backdrop-filter\s*:/.test(line)) continue;
        if (line.includes('@supports') || /backdrop-filter\s*:\s*none\b/.test(line)) continue;
        if (!line.includes('var(--glass-blur)')) {
          violations.push(`${relative(SRC_DIR, file)}:${i + 1}: ${line}`);
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it('retires legacy --radius-xs and --radius-md outside tokens.css', () => {
    const violations: string[] = [];
    for (const file of cssFiles) {
      if (file === TOKENS_PATH) continue;
      const clean = stripComments(readNormalized(file));
      for (const legacy of ['--radius-xs', '--radius-md']) {
        if (clean.includes(legacy)) {
          violations.push(`${relative(SRC_DIR, file)}: uses legacy ${legacy}`);
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it('keeps every non-test CSS file at or below 250 lines', () => {
    const violations: string[] = [];
    for (const file of cssFiles) {
      const count = lineCount(readNormalized(file));
      if (count > 250) {
        violations.push(`${relative(SRC_DIR, file)}: ${count} lines (> 250)`);
      }
    }
    expect(violations).toEqual([]);
  });

  it('keeps every non-test TS/TSX file at or below 250 lines', () => {
    const violations: string[] = [];
    for (const file of tsFiles) {
      const count = lineCount(readNormalized(file));
      if (count > 250) {
        violations.push(`${relative(SRC_DIR, file).replace(/\\/g, '/')}: ${count} lines (> 250)`);
      }
    }
    expect(violations).toEqual([]);
  });

  it('keeps the five decompressed hotspot files at or below 220 lines', () => {
    const violations: string[] = [];
    for (const rel of HOTSPOT_FILES) {
      const count = lineCount(readNormalized(join(SRC_DIR, rel)));
      if (count > 220) {
        violations.push(`${rel}: ${count} lines (> 220)`);
      }
    }
    expect(violations).toEqual([]);
  });

  describe('top-bar chrome parity', () => {
    it('ShareViewButton matches header bar glass, border, radius, typography, and 32px height', () => {
      const rule = extractRuleBlock(stripComments(readNormalized(join(SRC_DIR, 'ui/ShareViewButton.css'))), '.share-view-btn');
      expect(rule).toMatch(/\bheight:\s*32px;/);
      expect(rule).toContain('var(--glass-fill)');
      expect(rule).toContain('var(--glass-edge)');
      expect(rule).toContain('var(--glass-blur)');
      expect(rule).toContain('var(--radius-control)');
      expect(rule).toContain('var(--t-label)');
    });

    it('TourExplorer button matches header bar glass, border, radius, typography, and 32px height', () => {
      const rule = extractRuleBlock(stripComments(readNormalized(join(SRC_DIR, 'ui/TourExplorer.css'))), '.tour-explorer__btn');
      expect(rule).toMatch(/\bheight:\s*32px;/);
      expect(rule).toContain('var(--glass-fill)');
      expect(rule).toContain('var(--glass-edge)');
      expect(rule).toContain('var(--glass-blur)');
      expect(rule).toContain('var(--radius-control)');
      expect(rule).toContain('var(--t-label)');
    });

    it('HeaderSearch input and Filters button match header bar glass, border, radius, and 32px height', () => {
      const css = stripComments(readNormalized(join(SRC_DIR, 'simulation/HeaderSearch.css')));
      for (const selector of ['.header-search__input', '.header-search__filter-btn']) {
        const rule = extractRuleBlock(css, selector);
        expect(rule, selector).toMatch(/\bheight:\s*32px;/);
        expect(rule, selector).toContain('var(--glass-fill)');
        expect(rule, selector).toContain('var(--glass-edge)');
        expect(rule, selector).toContain('var(--glass-blur)');
        expect(rule, selector).toContain('var(--radius-control)');
      }
      expect(extractRuleBlock(css, '.header-search__filter-btn')).toContain('var(--t-label)');
    });

    it('collapsed desktop StatusWindow aligns to the 32px header chrome bar via GlassSurface', () => {
      const glassRule = extractRuleBlock(stripComments(readNormalized(join(SRC_DIR, 'ui/GlassSurface.css'))), '.glass-surface');
      expect(glassRule).toContain('var(--glass-fill)');
      expect(glassRule).toContain('var(--glass-edge)');
      expect(glassRule).toContain('var(--glass-blur)');

      const statusCss = stripComments(readNormalized(join(SRC_DIR, 'simulation/StatusWindow.css')));
      const collapsedRoot = extractRuleBlock(statusCss, '.status-window[data-desktop-collapsed]');
      const collapsedSurface = extractRuleBlock(statusCss, '.status-window[data-desktop-collapsed] .status-window__surface');
      const collapsedData = extractRuleBlock(statusCss, '.status-window[data-desktop-collapsed] .status-window__data');

      expect(collapsedRoot).toMatch(/\btop:\s*22px;/);
      expect(collapsedSurface).toContain('border-radius: var(--radius-control)');
      expect(collapsedSurface).toContain('box-shadow: none');
      // 30px content + 1px top/bottom border on .glass-surface = 32px outer height
      expect(collapsedData).toMatch(/\bheight:\s*30px;/);
    });
  });
});
