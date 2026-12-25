import type { MutableRefObject } from 'react';
import type { NoradId, ObjectMeta } from '../../data/catalog-types.js';
import type { SelectableObject } from '../../state/selection-store.js';
import { BodyLabels, type BodyLabelRefs } from '../earth/BodyLabels.js';
import { classifyOrbitClass } from '../points/points-filters.js';
import type { ObjectLabelHandle } from '../../ui/ObjectLabel.js';
import { ObjectTether, type ObjectTetherHandle } from '../../ui/ObjectTether.js';
import { SceneLabels } from './SceneLabels.js';

export interface LiveSceneOverlaysProps {
  readonly contextLost: boolean;
  readonly tetherRef: MutableRefObject<ObjectTetherHandle | null>;
  readonly selectedTetherRef: MutableRefObject<ObjectTetherHandle | null>;
  readonly labelRefs: MutableRefObject<(ObjectLabelHandle | null)[]>;
  readonly bodyLabelsRef: MutableRefObject<BodyLabelRefs>;
  readonly objects: readonly ObjectMeta[];
  readonly byNorad: Readonly<Record<string, number>>;
  readonly featuredNames: readonly string[];
  readonly featuredNorads: readonly NoradId[];
  readonly selectedMeta: ObjectMeta | null;
  readonly resolvedSelected: SelectableObject | null;
  readonly resolvedHovered: SelectableObject | null;
}

/** HTML overlays tracking the live WebGL scene: context-loss notice, tethers, and projected labels. */
export function LiveSceneOverlays({
  contextLost,
  tetherRef,
  selectedTetherRef,
  labelRefs,
  bodyLabelsRef,
  objects,
  byNorad,
  featuredNames,
  featuredNorads,
  selectedMeta,
  resolvedSelected,
  resolvedHovered,
}: LiveSceneOverlaysProps) {
  return (
    <>
      {contextLost && (
        /* Rules.md's error table: never a black canvas. The scene stays
           mounted and repaints itself once the GPU hands the context back,
           so this says what is happening instead of forcing a reload. */
        <p className="live-scene__context-lost" role="status">
          The graphics context was lost — usually the browser reclaiming GPU memory. The view will return on its own.
        </p>
      )}
      {/* Name and class from the catalogue, which needs no position: on a cold
          start the resolve is null and nothing re-renders once it isn't. */}
      <ObjectTether
        ref={selectedTetherRef}
        name={selectedMeta?.name ?? ''}
        orbitClass={selectedMeta ? (classifyOrbitClass(selectedMeta) ?? 'unknown') : 'unknown'}
        altitudeKm={resolvedSelected?.altitudeKm ?? 0}
        selected
      />
      <ObjectTether
        ref={tetherRef}
        name={resolvedHovered?.name ?? ''}
        orbitClass={resolvedHovered?.orbitClass ?? 'unknown'}
        altitudeKm={resolvedHovered?.altitudeKm ?? 0}
      />
      <SceneLabels
        labelRefs={labelRefs}
        objects={objects}
        byNorad={byNorad}
        featuredNames={featuredNames}
        featuredNorads={featuredNorads}
        selectedName={selectedMeta?.name ?? ''}
      />
      <BodyLabels labelsRef={bodyLabelsRef} />
    </>
  );
}
