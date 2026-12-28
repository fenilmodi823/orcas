import { lazy, Suspense, useEffect } from 'react';
import { LandingSequence } from './landing/LandingSequence.js';
import { useGlobalHotkeys } from './state/use-global-hotkeys.js';
import { useReducedMotion } from './state/use-reduced-motion.js';
import { AppShellFallback } from './ui/AppShellFallback.js';

// Lazy-loaded so the design lab stays out of the main bundle (Rules.md:
// < 300 KB gzipped before the 3D chunk). No router dependency — a path
// check is all one extra route needs.
const DesignLab = lazy(() => import('./design/index.js'));
const CatalogDebug = lazy(() =>
  import('./data/CatalogDebug.js').then((m) => ({ default: m.CatalogDebug })),
);
const PropagationDebug = lazy(() =>
  import('./propagation/PropagationDebug.js').then((m) => ({ default: m.PropagationDebug })),
);
const SimulationDebug = lazy(() =>
  import('./simulation/SimulationDebug.js').then((m) => ({ default: m.SimulationDebug })),
);
const PointsDebug = lazy(() =>
  import('./renderer/points/PointsDebug.js').then((m) => ({ default: m.PointsDebug })),
);
// The 3D stack itself is lazy for the same reason the debug routes are:
// three + R3F + drei were the whole of the eager payload otherwise.
// `LandingSequence` below deliberately stays eager so the intro renders from
// frame one while this chunk streams in behind it. M1.9: `/` runs the
// live catalogue scene.
const SimulationView = lazy(() =>
  import('./simulation/SimulationView.js').then((m) => ({ default: m.SimulationView })),
);

function Simulation() {
  return (
    <>
      <Suspense fallback={<AppShellFallback />}>
        <SimulationView />
      </Suspense>
      {/* Mounted alongside the Canvas, never gating it — Branding.md:
          the sequence must never block the scene loading behind it. */}
      <LandingSequence />
    </>
  );
}

/** Thin shell. Proves packages/orcas-scene renders inside the frontend workspace. */
export function App() {
  // App-wide, as the hook's own docstring says: it used to live inside `/`
  // only, so Space and Escape did nothing on the `/points` route that runs
  // the same live scene. Called before any early return, as hooks must be.
  useGlobalHotkeys();
  // The CSS fallbacks key off this, so the in-app Motion on/off overrides the OS setting.
  const reducedMotion = useReducedMotion();
  useEffect(() => {
    document.documentElement.dataset.motion = reducedMotion ? 'reduce' : 'full';
  }, [reducedMotion]);

  if (window.location.pathname === '/design') {
    return (
      <Suspense fallback={<AppShellFallback />}>
        <DesignLab />
      </Suspense>
    );
  }
  if (window.location.pathname === '/catalog') {
    return (
      <Suspense fallback={<AppShellFallback />}>
        <CatalogDebug />
      </Suspense>
    );
  }
  if (window.location.pathname === '/propagation') {
    return (
      <Suspense fallback={<AppShellFallback />}>
        <PropagationDebug />
      </Suspense>
    );
  }
  if (window.location.pathname === '/keyframes') {
    return (
      <Suspense fallback={<AppShellFallback />}>
        <SimulationDebug />
      </Suspense>
    );
  }
  if (window.location.pathname === '/points') {
    return (
      <Suspense fallback={<AppShellFallback />}>
        <PointsDebug />
      </Suspense>
    );
  }
  return <Simulation />;
}
