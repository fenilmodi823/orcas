import { COMPARE_REFERENCES, type ActiveCompareReferenceId } from '../renderer/models/size-silhouettes.js';
import { useToolboxStore } from '../state/toolbox-store.js';
import './CompareSizeBar.css';

const REF_IDS: readonly ActiveCompareReferenceId[] = ['astronaut', 'bus', 'pitch'];

export interface CompareSizeBarProps {
  /** Real-world span of the selected 3D model in meters, when known. */
  readonly objectSpanM?: number | null;
  /** Apply full section padding and top divider when mounted directly in a panel body. */
  readonly section?: boolean;
}

function formatSpanM(spanM: number): string {
  return spanM >= 10 ? `${Math.round(spanM)} m` : `${spanM.toFixed(1)} m`;
}

/**
 * NASA Eyes–style 1:1 wireframe size reference toggle bar (Astronaut, Bus, Pitch).
 * Clicking an active reference toggles back to `'none'`.
 */
export function CompareSizeBar({ objectSpanM = null, section = false }: CompareSizeBarProps) {
  const compareRef = useToolboxStore((s) => s.compareRef);
  const setCompareRef = useToolboxStore((s) => s.setCompareRef);

  const scaleNote =
    objectSpanM !== null && Number.isFinite(objectSpanM) && objectSpanM > 0
      ? `1:1 scale · ${formatSpanM(objectSpanM)}`
      : '1:1 scale';

  return (
    <div className={section ? 'compare-size compare-size--section' : 'compare-size'}>
      <div className="compare-size__head">
        <span className="compare-size__label">Compare size</span>
        <span className="compare-size__meta">{scaleNote}</span>
      </div>
      <div className="compare-size__pills" role="group" aria-label="1:1 scale reference">
        {REF_IDS.map((id) => {
          const active = compareRef === id;
          return (
            <button
              key={id}
              type="button"
              className="compare-size__pill"
              aria-pressed={active}
              title="Toggle 1:1 wireframe scale reference beside 3D model"
              onClick={() => setCompareRef(active ? 'none' : id)}
            >
              {COMPARE_REFERENCES[id].label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
