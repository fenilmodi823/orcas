import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const SCENE_SRC_DIR = resolve(process.cwd(), '../packages/orcas-scene/src');
const SCENE_TOKENS_PATH = join(SCENE_SRC_DIR, 'scene-tokens.ts');
const TOKENS_CSS_PATH = resolve(process.cwd(), 'src/styles/tokens.css');

const COLOUR_LITERAL_RE = /#[0-9a-fA-F]{3,8}\b|\brgba?\s*\(|\bhsla?\s*\(/;

function collectTsxFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) return collectTsxFiles(full);
    return full.endsWith('.tsx') ? [full] : [];
  });
}

function readNormalized(filePath: string): string {
  return readFileSync(filePath, 'utf8').replace(/\r\n/g, '\n');
}

function parseTokensCss(css: string): Map<string, string> {
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const map = new Map<string, string>();
  const re = /(?:^|[{;\s])(--[a-zA-Z0-9_-]+)\s*:\s*([^;]+);/gm;
  for (const m of clean.matchAll(re)) {
    map.set(m[1], m[2].trim());
  }
  return map;
}

describe('packages/orcas-scene CSS design tokens', () => {
  it('forbids raw #hex, rgb(), and hsl() colour literals in all .tsx files under packages/orcas-scene/src', () => {
    const tsxFiles = collectTsxFiles(SCENE_SRC_DIR);
    expect(tsxFiles.length).toBeGreaterThan(0);

    const violations: string[] = [];
    for (const file of tsxFiles) {
      const lines = readNormalized(file).split('\n');
      for (let i = 0; i < lines.length; i++) {
        if (COLOUR_LITERAL_RE.test(lines[i])) {
          violations.push(`${relative(SCENE_SRC_DIR, file)}:${i + 1}: ${lines[i].trim()}`);
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it('defines scene-tokens.ts with only token names and canonical fallbacks present verbatim in tokens.css', () => {
    expect(existsSync(SCENE_TOKENS_PATH)).toBe(true);

    const tokensCss = parseTokensCss(readNormalized(TOKENS_CSS_PATH));
    const source = readNormalized(SCENE_TOKENS_PATH);

    const tokenNameMatches = [...source.matchAll(/['"](--[a-zA-Z0-9_-]+)['"]/g)];
    expect(tokenNameMatches.length).toBeGreaterThan(0);
    for (const m of tokenNameMatches) {
      expect(tokensCss.has(m[1]), `Unknown token ${m[1]} in scene-tokens.ts`).toBe(true);
    }

    const entryRe = /['"](--[a-zA-Z0-9_-]+)['"]\s*:\s*['"]([^'"]+)['"]/g;
    const entries = [...source.matchAll(entryRe)];
    expect(entries.length).toBeGreaterThan(0);
    for (const [, name, fallback] of entries) {
      expect(fallback).toBe(tokensCss.get(name));
    }
  });

  it('readSceneToken resolves CSS custom properties from :root with tokens.css fallback', async () => {
    const { readSceneToken } = await import('@orcas/scene');
    const tokensCss = parseTokensCss(readNormalized(TOKENS_CSS_PATH));

    expect(readSceneToken('--deep')).toBe(tokensCss.get('--deep'));
    expect(readSceneToken('--orca-cyan')).toBe(tokensCss.get('--orca-cyan'));

    document.documentElement.style.setProperty('--orca-cyan', '#123456');
    try {
      expect(readSceneToken('--orca-cyan')).toBe('#123456');
    } finally {
      document.documentElement.style.removeProperty('--orca-cyan');
    }
  });
});
