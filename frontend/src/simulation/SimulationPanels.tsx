import { AnimatePresence, motion } from 'framer-motion';
import type { CatalogProvenance } from '../data/catalog-provenance.js';
import type { LiveSceneState } from '../renderer/live/use-live-scene.js';
import { BottomSheet } from '../ui/BottomSheet.js';
import { ObjectNotFound } from '../ui/ObjectNotFound.js';
import { PanelErrorBoundary } from '../ui/PanelErrorBoundary.js';
import { useReducedMotion } from '../state/use-reduced-motion.js';
import { useSelectionStore } from '../state/selection-store.js';
import { useViewStore } from '../state/view-store.js';
import { SimulationObjectPanel } from './SimulationObjectPanel.js';
import { SimulationBodyPanel } from './SimulationBodyPanel.js';
import type { TimeRange } from './coverage.js';
import { useSelectedBody } from './use-selected-body.js';

/** Design.md §5: panels spring, stiffness 220 / damping 26. */
const PANEL_SPRING = { type: 'spring', stiffness: 220, damping: 26 } as const;

/**
 * The left panel, for a satellite, a body (B.15, S5a), or an unknown `?object=` link (R3 B.33).
 * The trail above it lives in the header (Stage B §5.3).
 */
export function SimulationPanels({
  scene,
  provenance,
  range = null,
  onJumpToTime,
}: {
  readonly scene: LiveSceneState;
  readonly provenance: CatalogProvenance;
  readonly range?: TimeRange | null;
  readonly onJumpToTime?: (utcMs: number) => void;
}) {
  const reducedMotion = useReducedMotion();
  const meta = scene.selectedObjectMeta;
  const body = useSelectedBody();
  const requestedObject = useSelectionStore((s) => s.requestedObject);
  const clearSelection = useSelectionStore((s) => s.clearSelection);
  const panelCollapsed = useViewStore((s) => s.panelCollapsed);
  const notFoundId = !meta && !body && requestedObject && scene.byNorad[requestedObject] === undefined ? requestedObject : null;
  const compact = Boolean(notFoundId) || panelCollapsed;
  // Reduced motion fades the panel in place rather than sliding it (P4.D21).
  const panelOffset = reducedMotion ? { opacity: 0 } : { opacity: 0, x: -16 };

  return (
    <>
      <AnimatePresence>
        {(meta || body || notFoundId) && (
          <motion.div
            key="object-panel"
            className={compact ? 'simulation__panel simulation__panel--compact' : 'simulation__panel'}
            initial={panelOffset}
            animate={{ opacity: 1, x: 0 }}
            exit={panelOffset}
            transition={PANEL_SPRING}
          >
            <PanelErrorBoundary label="Object panel">
              <BottomSheet
                key={meta ? `object-${meta.norad}` : body ? `body-${body.id}` : `missing-${notFoundId ?? ''}`}
                label="Selected object"
                chromeId="object-sheet"
              >
                {meta ? (
                  <SimulationObjectPanel scene={scene} meta={meta} provenance={provenance} />
                ) : body ? (
                  <SimulationBodyPanel scene={scene} body={body} range={range} onJumpToTime={onJumpToTime} />
                ) : (
                  notFoundId && <ObjectNotFound requestedId={notFoundId} onClear={clearSelection} />
                )}
              </BottomSheet>
            </PanelErrorBoundary>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
