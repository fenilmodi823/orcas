import { useEffect, useMemo } from 'react';
import { ArrowLeftRight, Crosshair, Ruler, X } from 'lucide-react';
import { Vector3 } from 'three';
import { requestMoonSystem } from '../data/moon-systems.js';
import { useMoonSystemsVersion } from '../data/use-moon-systems.js';
import { usePlanetEphemerisState } from '../data/use-planet-ephemeris.js';
import type { LiveSceneState } from '../renderer/live/use-live-scene.js';
import {
  formatDistanceKmAu, formatLightTime, resolveEntityPositionKm, resolveEntityVelocityKmS,
} from '../renderer/paths/entity-kinematics.js';
import { BODIES, bodyById } from '../renderer/solar/bodies.js';
import { createFrameState } from '../simulation/frame-state.js';
import { useSimulationClock } from '../simulation/use-simulation-clock.js';
import { useSelectionStore } from '../state/selection-store.js';
import { sameEntityTarget, useToolboxStore, type EntityTarget } from '../state/toolbox-store.js';
import { GlassSurface } from './GlassSurface.js';
import './DistanceToolPopover.css';

interface DistanceToolPopoverProps {
  readonly scene: LiveSceneState;
}

const SOLAR_BODIES = BODIES.filter((b) => b.kind !== 'spacecraft');
const SPACECRAFT_BODIES = BODIES.filter((b) => b.kind === 'spacecraft');
const FALLBACK_LOOP = { frameStateRef: { current: createFrameState(0) }, startEpochMs: 0 };
const _pA = new Vector3(), _pB = new Vector3(), _vA = new Vector3(), _vB = new Vector3(), _dP = new Vector3(), _dV = new Vector3();

const encodeTarget = (t: EntityTarget) => (t.kind === 'body' ? `body:${t.id}` : `norad:${t.norad}`);
const decodeTarget = (v: string): EntityTarget =>
  v.startsWith('norad:') ? { kind: 'norad', norad: v.slice(6) } : { kind: 'body', id: v.slice(5) };

function formatRadialSpeed(kmS: number | null): string {
  if (kmS === null || !Number.isFinite(kmS)) return '—';
  const mag = Math.abs(kmS);
  if (mag < 0.005) return '0.00 km/s';
  return `${kmS > 0 ? '+' : '−'}${mag.toFixed(2)} km/s (${kmS < 0 ? 'closing' : 'opening'})`;
}

function DistanceToolBody({ scene }: DistanceToolPopoverProps) {
  const clockLoop = scene.loop ?? FALLBACK_LOOP;
  useSimulationClock(clockLoop);

  const ephemeris = usePlanetEphemerisState();
  useMoonSystemsVersion();

  const targetA = useToolboxStore((s) => s.targetA);
  const targetB = useToolboxStore((s) => s.targetB);
  const setTargetA = useToolboxStore((s) => s.setTargetA);
  const setTargetB = useToolboxStore((s) => s.setTargetB);
  const swapTargets = useToolboxStore((s) => s.swapTargets);
  const setRulerOpen = useToolboxStore((s) => s.setRulerOpen);
  const selectedNorad = useSelectionStore((s) => s.selectedNorad);
  const selectedBody = useSelectionStore((s) => s.selectedBody);

  useEffect(() => {
    for (const target of [targetA, targetB]) {
      const body = target.kind === 'body' ? bodyById(target.id) : undefined;
      if (body?.horizons) requestMoonSystem(body.horizons.file);
    }
  }, [targetA, targetB]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      setRulerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [setRulerOpen]);

  const satOptions = useMemo(() => {
    const map = new Map<string, string>();
    if (selectedNorad) map.set(selectedNorad, scene.selectedObjectMeta?.name ?? `NORAD ${selectedNorad}`);
    const norads = scene.featuredNorads ?? [];
    const names = scene.featuredNames ?? [];
    for (let i = 0; i < norads.length; i++) {
      const id = norads[i]!;
      if (!map.has(id)) map.set(id, names[i] ?? `NORAD ${id}`);
    }
    for (const target of [targetA, targetB]) {
      if (target.kind === 'norad' && !map.has(target.norad)) {
        const found = (scene.objects ?? []).find((o) => o.norad === target.norad);
        map.set(target.norad, found?.name ?? `NORAD ${target.norad}`);
      }
    }
    return Array.from(map.entries()).map(([norad, name]) => ({ norad, name }));
  }, [selectedNorad, scene.selectedObjectMeta, scene.featuredNorads, scene.featuredNames, scene.objects, targetA, targetB]);

  const frame = clockLoop.frameStateRef.current;
  const byNorad = scene.byNorad ?? {};
  const okA = resolveEntityPositionKm(targetA, frame, byNorad, ephemeris, _pA);
  const okB = resolveEntityPositionKm(targetB, frame, byNorad, ephemeris, _pB);
  const distKm = okA && okB ? _pA.distanceTo(_pB) : null;

  let radialKmS: number | null = null;
  if (distKm !== null && distKm > 0) {
    if (resolveEntityVelocityKmS(targetA, frame, byNorad, ephemeris, _vA) && resolveEntityVelocityKmS(targetB, frame, byNorad, ephemeris, _vB)) {
      radialKmS = _dP.subVectors(_pB, _pA).dot(_dV.subVectors(_vB, _vA)) / distKm;
    }
  }

  const distText = distKm !== null ? formatDistanceKmAu(distKm) : { primary: 'Loading…', secondary: null };
  const selectedTarget: EntityTarget | null = selectedNorad
    ? { kind: 'norad', norad: selectedNorad }
    : selectedBody ? { kind: 'body', id: selectedBody } : null;

  const renderSelect = (id: string, label: string, value: EntityTarget, onChange: (t: EntityTarget) => void) => (
    <label className="distance-tool__field" htmlFor={id}>
      <span className="distance-tool__field-label">{label}</span>
      <select id={id} className="distance-tool__select" value={encodeTarget(value)} onChange={(e) => onChange(decodeTarget(e.target.value))}>
        <optgroup label="Solar System Bodies">
          {SOLAR_BODIES.map((b) => <option key={b.id} value={`body:${b.id}`}>{b.name}</option>)}
        </optgroup>
        <optgroup label="Deep-Space Spacecraft">
          {SPACECRAFT_BODIES.map((b) => <option key={b.id} value={`body:${b.id}`}>{b.name}</option>)}
        </optgroup>
        {satOptions.length > 0 && (
          <optgroup label="Satellites">
            {satOptions.map((s) => <option key={s.norad} value={`norad:${s.norad}`}>{s.name} ({s.norad})</option>)}
          </optgroup>
        )}
      </select>
    </label>
  );

  return (
    <GlassSurface variant="floating" elevation={3} className="distance-tool__popover">
      <div className="distance-tool__dialog" role="dialog" aria-label="Distance measurement tool">
        <div className="distance-tool__head">
          <span className="distance-tool__title">Distance ruler</span>
          <div className="distance-tool__head-actions">
            {selectedTarget && !sameEntityTarget(selectedTarget, targetA) && (
              <button
                type="button"
                className="distance-tool__chip-btn"
                onClick={() => (sameEntityTarget(selectedTarget, targetB) ? swapTargets() : setTargetA(selectedTarget))}
              >
                <Crosshair size={12} aria-hidden />
                <span>Use selected</span>
              </button>
            )}
            <button type="button" className="distance-tool__icon-btn" aria-label="Swap targets" onClick={swapTargets}>
              <ArrowLeftRight size={14} aria-hidden />
            </button>
            <button type="button" className="distance-tool__icon-btn" aria-label="Close distance tool" onClick={() => setRulerOpen(false)}>
              <X size={14} aria-hidden />
            </button>
          </div>
        </div>
        <div className="distance-tool__pickers">
          {renderSelect('distance-target-a', 'From', targetA, setTargetA)}
          {renderSelect('distance-target-b', 'To', targetB, setTargetB)}
        </div>
        <dl className="distance-tool__readouts">
          <div className="distance-tool__row">
            <dt className="distance-tool__label">Distance</dt>
            <dd className="distance-tool__value">
              <span>{distText.primary}</span>
              {distText.secondary && <span className="distance-tool__sub">{distText.secondary}</span>}
            </dd>
          </div>
          <div className="distance-tool__row">
            <dt className="distance-tool__label">Light time</dt>
            <dd className="distance-tool__value">{distKm !== null ? formatLightTime(distKm) : '—'}</dd>
          </div>
          <div className="distance-tool__row">
            <dt className="distance-tool__label">Range rate</dt>
            <dd className="distance-tool__value">{formatRadialSpeed(radialKmS)}</dd>
          </div>
        </dl>
      </div>
    </GlassSurface>
  );
}

export function DistanceToolPopover({ scene }: DistanceToolPopoverProps) {
  const rulerOpen = useToolboxStore((s) => s.rulerOpen);
  const toggleRuler = useToolboxStore((s) => s.toggleRuler);
  const handleToggle = () => {
    const { selectedNorad, selectedBody } = useSelectionStore.getState();
    toggleRuler(selectedNorad ? { kind: 'norad', norad: selectedNorad } : selectedBody ? { kind: 'body', id: selectedBody } : null);
  };
  return (
    <div className="distance-tool">
      <button
        type="button"
        className="distance-tool__trigger"
        aria-expanded={rulerOpen}
        aria-label="Measure distance between two objects"
        data-active={rulerOpen ? '' : undefined}
        onClick={handleToggle}
      >
        <Ruler size={14} aria-hidden />
        <span className="distance-tool__trigger-label">Measure</span>
      </button>
      {rulerOpen && <DistanceToolBody scene={scene} />}
    </div>
  );
}
