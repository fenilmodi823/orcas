import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { isUnderChrome } from '../state/chrome-rects.js';
import { useSelectionStore } from '../state/selection-store.js';
import { resetModelManifestForTest } from '../data/use-model-manifest.js';
import { parseHorizonsManifest } from '../data/horizons-manifest.js';
import { resetHorizonsManifestForTest } from '../data/use-horizons-manifest.js';
import { resetMoonSystems } from '../data/moon-systems.js';
import type { ModelManifest } from '../data/model-manifest.js';
import { bodyById } from '../renderer/solar/bodies.js';
import type { LiveSceneState } from '../renderer/live/use-live-scene.js';
import { SimulationBodyPanel } from './SimulationBodyPanel.js';

const rect = { x: 16, y: 16, width: 340, height: 600, left: 16, top: 16, right: 356, bottom: 616, toJSON: () => ({}) } as DOMRectReadOnly;
const fakeScene = { loop: { frameStateRef: { current: { epochMs: 0 } }, startEpochMs: Date.parse('2026-11-01T00:00:00Z') } } as unknown as LiveSceneState;
const realManifestRaw = JSON.parse(readFileSync(resolve(process.cwd(), 'public/ephemeris/horizons/manifest.json'), 'utf8'));

describe('SimulationBodyPanel', () => {
  const original = HTMLElement.prototype.getBoundingClientRect;
  afterEach(() => {
    HTMLElement.prototype.getBoundingClientRect = original;
    resetModelManifestForTest(null);
    resetHorizonsManifestForTest();
    resetMoonSystems();
    useSelectionStore.setState({ selectedBody: null, selectedNorad: null, requestedObject: null });
    vi.unstubAllGlobals();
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

  it('says "Schematic 3D class shape — actual appearance not available" for an unmodelled spacecraft, but not for planets', () => {
    const nh = bodyById('new-horizons');
    if (!nh) throw new Error('no new-horizons');
    const { unmount } = render(<SimulationBodyPanel scene={fakeScene} body={nh} />);
    expect(screen.getByText('Schematic 3D class shape — actual appearance not available')).toBeTruthy();
    unmount();

    const jupiter = bodyById('jupiter');
    if (!jupiter) throw new Error('no jupiter');
    render(<SimulationBodyPanel scene={fakeScene} body={jupiter} />);
    expect(screen.queryByText('Schematic 3D class shape — actual appearance not available')).toBeNull();
    expect(screen.queryByText(/^3D model:/)).toBeNull();
  });

  it('wires Related chips on Jupiter and selects the chosen spacecraft', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify(realManifestRaw), { status: 200 })),
    );
    const jupiter = bodyById('jupiter')!;
    render(<SimulationBodyPanel scene={fakeScene} body={jupiter} />);
    const junoChip = await screen.findByRole('button', { name: 'Juno' });
    fireEvent.click(junoChip);
    expect(useSelectionStore.getState().selectedBody).toBe('juno');
  });

  it('wires Events on a spacecraft, disables out-of-range rows, and calls onJumpToTime for in-range rows', async () => {
    const manifest = parseHorizonsManifest(realManifestRaw);
    expect(manifest.exportedDate).toBeTruthy();
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string | URL) => {
        if (String(url).includes('manifest.json')) return new Response(JSON.stringify(realManifestRaw), { status: 200 });
        return new Response('missing', { status: 404 });
      }),
    );
    const onJumpToTime = vi.fn();
    const ec = bodyById('europa-clipper')!;
    const range = { startMs: Date.parse('2026-09-01T00:00:00Z'), endMs: Date.parse('2026-12-16T00:00:00Z') };
    render(<SimulationBodyPanel scene={fakeScene} body={ec} range={range} onJumpToTime={onJumpToTime} />);
    const dataBegins = await screen.findByRole('button', { name: /Data begins/ });
    expect((dataBegins as HTMLButtonElement).disabled).toBe(true);
    const flownEnds = screen.getByRole('button', { name: /Flown data ends, prediction begins/ });
    expect((flownEnds as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(flownEnds);
    expect(onJumpToTime).toHaveBeenCalledTimes(1);
    expect(await screen.findByText("Closest approaches unavailable: the spacecraft data didn't load.")).toBeTruthy();
  });

  it('renders ObjectAbout for planets, moons, and deep-space spacecraft between summary/pending and detail groups', () => {
    for (const [id, expectedSource] of [
      ['jupiter', 'Source: NASA Science / JPL SSD'],
      ['io', 'Source: NASA Science / JPL SSD'],
      ['jwst', 'Source: NASA / ESA / CSA'],
    ] as const) {
      const b = bodyById(id)!;
      const { container, unmount } = render(<SimulationBodyPanel scene={fakeScene} body={b} />);
      const aboutEl = screen.getByRole('region', { name: 'About' });
      const detailEl = container.querySelector('.object-detail')!;
      expect(aboutEl.compareDocumentPosition(detailEl) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(screen.getByText(expectedSource)).toBeTruthy();
      unmount();
    }
  });
});
