import type { CameraSystem } from './camera-system.js';
import type { FrameState } from '../../simulation/frame-state.js';

/** The epoch every fixture frame starts at; the target's +Y travel is measured from it. */
export const FIXTURE_EPOCH_MS = 1_000_000;

export function fakeFrame(positionsKm: number[][]): FrameState {
  const n = positionsKm.length;
  const positions = new Float32Array(3 * n);
  const velocities = new Float32Array(3 * n);
  positionsKm.forEach((p, i) => {
    positions[i * 3] = p[0];
    positions[i * 3 + 1] = p[1];
    positions[i * 3 + 2] = p[2];
    velocities[i * 3 + 1] = 7.6; // +Y motion
  });
  return { epochMs: FIXTURE_EPOCH_MS, count: n, generation: 0, positions, velocities, flags: new Uint8Array(n) };
}

/** Advance a flyTo/flyToEarth promise to completion by pumping frames, with
 * the target advancing along +Y at 7.6 km/s. */
export async function runFlight(sys: CameraSystem, p: Promise<void>, frame: FrameState, frames = 320): Promise<void> {
  let epochMs = frame.epochMs;
  for (let i = 0; i < frames; i++) {
    epochMs += 1000 / 60;
    frame.positions[1] = 7.6 * ((epochMs - FIXTURE_EPOCH_MS) / 1000);
    (frame as { epochMs: number }).epochMs = epochMs;
    sys.update(1 / 60, frame);
  }
  await p;
}
