import type { MutableRefObject, ReactElement } from 'react';
import type { FrameState } from '../../simulation/frame-state.js';
import { ConjunctionEncounter3D } from './ConjunctionEncounter3D.js';
import { DistanceRuler3D } from './DistanceRuler3D.js';
import { ReferenceOverlays3D } from './ReferenceOverlays3D.js';

interface Props {
  readonly frameStateRef: MutableRefObject<FrameState>;
  readonly byNorad: Readonly<Record<string, number>>;
}

/** Groups interactive 3D tool overlays mounted downstream of CameraController. */
export function SceneToolOverlays({ frameStateRef, byNorad }: Props): ReactElement {
  return (
    <>
      <ConjunctionEncounter3D frameStateRef={frameStateRef} byNorad={byNorad} />
      <DistanceRuler3D frameStateRef={frameStateRef} byNorad={byNorad} />
      <ReferenceOverlays3D frameStateRef={frameStateRef} />
    </>
  );
}
