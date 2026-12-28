const SCENE_TOKEN_FALLBACKS = {
  '--deep': '#0e1626',
  '--orca-cyan': '#00e5ff',
} as const;

export type SceneTokenName = keyof typeof SCENE_TOKEN_FALLBACKS;

/**
 * Read a CSS design token from `:root`, falling back to its canonical
 * `tokens.css` value in headless or JSDOM environments without attached styles.
 */
export function readSceneToken(name: SceneTokenName): string {
  if (typeof document !== 'undefined' && typeof getComputedStyle === 'function') {
    const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    if (value) return value;
  }
  return SCENE_TOKEN_FALLBACKS[name];
}
