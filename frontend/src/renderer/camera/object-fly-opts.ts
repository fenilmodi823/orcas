import { getModelManifest } from '../../data/use-model-manifest.js';
import { useSelectionStore } from '../../state/selection-store.js';
import { modelFrameRadiusKm } from '../models/model-placement.js';
import { modelFor } from '../models/model-registry.js';
import { WATCH_FRAMING_KM } from './camera-tunables.js';
import type { FlyOpts } from './flight.js';

/** Flight framing options for a catalogue satellite: Watch stands back, modelled satellites frame real size. */
export function objectFlyOpts(
  index: number,
  byNorad: Readonly<Record<string, number>>,
): FlyOpts | undefined {
  const { watchPair, selectedNorad } = useSelectionStore.getState();
  const norad = watchPair && byNorad[watchPair.follow] === index ? watchPair.follow : selectedNorad;
  const row = norad ? modelFor(getModelManifest(), { kind: 'norad', norad }) : null;
  const objectRadiusKm = row ? modelFrameRadiusKm(row) : undefined;
  if (watchPair && byNorad[watchPair.follow] === index) {
    return objectRadiusKm !== undefined ? { radiusKm: WATCH_FRAMING_KM, objectRadiusKm } : { radiusKm: WATCH_FRAMING_KM };
  }
  return objectRadiusKm !== undefined ? { objectRadiusKm } : undefined;
}
