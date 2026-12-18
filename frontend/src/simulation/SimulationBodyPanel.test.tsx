import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { isUnderChrome } from '../state/chrome-rects.js';
import { resetModelManifestForTest } from '../data/use-model-manifest.js';
import type { ModelManifest } from '../data/model-manifest.js';
import { bodyById } from '../renderer/solar/bodies.js';
import type { LiveSceneState } from '../renderer/live/use-live-scene.js';
import { SimulationBodyPanel } from './SimulationBodyPanel.js';

const rect = { x: 16, y: 16, width: 340, height: 600, left: 16, top: 16, right: 356, bottom: 616, toJSON: () => ({}) } as DOMRectReadOnly;
const fakeScene = { loop: { frameStateRef: { current: { epochMs: 0 } }, startEpochMs: Date.parse('2026-11-01T00:00:00Z') } } as unknown as LiveSceneState;

describe('SimulationBodyPanel', () => {
  const original = HTMLElement.prototype.getBoundingClientRect;
  afterEach(() => {
    HTMLElement.prototype.getBoundingClientRect = original;
    resetModelManifestForTest(null);
  });

  it('registers its glass as chrome, so labels hide under it', () => {
    HTMLElement.prototype.getBoundingClientRect = () => rect;
    const body = bodyById('jupiter');
    if (!body) throw new Error('no jupiter');
    const { unmount } = render(<SimulationBodyPanel scene={fakeScene} body={body} />);
    expect(isUnderChrome(100, 100)).toBe(true);
    unmount();
    expect(isUnderChrome(100, 100)).toBe(false);
  });

  it('credits a modelled spacecraft and marks orientation approximate', () => {
    const manifest: ModelManifest = {
      version: 1,
      models: [
        {
          key: { kind: 'spacecraft', id: 'jwst' },
          file: '/models/jwst.glb',
          sourceUrl: 'https://science.nasa.gov/3d-resources/james-webb-space-telescope-b/',
          licence: 'NASA-3D-Resources README: "These assets are free and without copyright."',
          credit: 'NASA/Christopher R. Meaney',
          logo: 'none found',
          realSizeM: 21.197,
          realSizeCitation: 'https://science.nasa.gov/mission/webb/fact-sheet/',
          nativeLongestM: 20.996,
          poseAxis: [0, -1, 0],
          trianglesBefore: 99239,
          trianglesAfter: 84741,
          drawCalls: 36,
          bytesBefore: 1004248,
          bytesAfter: 950964,
        },
      ],
    };
    resetModelManifestForTest(manifest);
    const jwst = bodyById('jwst');
    if (!jwst) throw new Error('no jwst');
    render(<SimulationBodyPanel scene={fakeScene} body={jwst} />);
    expect(screen.getByText('3D model: NASA/Christopher R. Meaney. Orientation is approximate.')).toBeTruthy();
  });

  it('says "Actual appearance not available" for an unmodelled spacecraft, but not for planets', () => {
    const nh = bodyById('new-horizons');
    if (!nh) throw new Error('no new-horizons');
    const { unmount } = render(<SimulationBodyPanel scene={fakeScene} body={nh} />);
    expect(screen.getByText('Actual appearance not available')).toBeTruthy();
    unmount();

    const jupiter = bodyById('jupiter');
    if (!jupiter) throw new Error('no jupiter');
    render(<SimulationBodyPanel scene={fakeScene} body={jupiter} />);
    expect(screen.queryByText('Actual appearance not available')).toBeNull();
    expect(screen.queryByText(/^3D model:/)).toBeNull();
  });
});
