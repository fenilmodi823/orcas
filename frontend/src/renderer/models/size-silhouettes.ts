import type { CompareReferenceId } from '../../state/toolbox-store.js';

export type ActiveCompareReferenceId = Exclude<CompareReferenceId, 'none'>;

export interface CompareReferenceSpec {
  readonly label: string;
  readonly shortLabel: string;
  readonly spanM: number;
}

export const COMPARE_REFERENCES: Readonly<Record<ActiveCompareReferenceId, CompareReferenceSpec>> = {
  astronaut: { label: 'Astronaut (1.8 m)', shortLabel: 'Astronaut', spanM: 1.75 },
  bus: { label: 'Bus (12 m)', shortLabel: 'Bus', spanM: 12.0 },
  pitch: { label: 'Pitch (105 m)', shortLabel: 'Pitch', spanM: 105.0 },
};

const M_TO_KM = 0.001;

function seg(out: number[], x1: number, y1: number, z1: number, x2: number, y2: number, z2: number): void {
  out.push(x1, y1, z1, x2, y2, z2);
}

function box(out: number[], x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): void {
  // Bottom and top rectangles
  seg(out, x0, y0, z0, x1, y0, z0);
  seg(out, x1, y0, z0, x1, y0, z1);
  seg(out, x1, y0, z1, x0, y0, z1);
  seg(out, x0, y0, z1, x0, y0, z0);
  seg(out, x0, y1, z0, x1, y1, z0);
  seg(out, x1, y1, z0, x1, y1, z1);
  seg(out, x1, y1, z1, x0, y1, z1);
  seg(out, x0, y1, z1, x0, y1, z0);
  // Vertical pillars
  seg(out, x0, y0, z0, x0, y1, z0);
  seg(out, x1, y0, z0, x1, y1, z0);
  seg(out, x1, y0, z1, x1, y1, z1);
  seg(out, x0, y0, z1, x0, y1, z1);
}

function rectXZ(out: number[], x0: number, x1: number, z0: number, z1: number): void {
  seg(out, x0, 0, z0, x1, 0, z0);
  seg(out, x1, 0, z0, x1, 0, z1);
  seg(out, x1, 0, z1, x0, 0, z1);
  seg(out, x0, 0, z1, x0, 0, z0);
}

function circleXY(out: number[], cx: number, cy: number, z: number, r: number, sides: number): void {
  for (let i = 0; i < sides; i++) {
    const a0 = (i / sides) * Math.PI * 2;
    const a1 = ((i + 1) / sides) * Math.PI * 2;
    seg(out, cx + Math.cos(a0) * r, cy + Math.sin(a0) * r, z, cx + Math.cos(a1) * r, cy + Math.sin(a1) * r, z);
  }
}

function circleXZ(out: number[], cx: number, cz: number, r: number, sides: number): void {
  for (let i = 0; i < sides; i++) {
    const a0 = (i / sides) * Math.PI * 2;
    const a1 = ((i + 1) / sides) * Math.PI * 2;
    seg(out, cx + Math.cos(a0) * r, 0, cz + Math.sin(a0) * r, cx + Math.cos(a1) * r, 0, cz + Math.sin(a1) * r);
  }
}

function buildAstronautM(out: number[]): void {
  // Helmet octagon centered at y = 0.725 m, r = 0.15 m -> top vertex at +0.875 m
  circleXY(out, 0, 0.725, 0, 0.15, 8);
  // Visor frame on front
  seg(out, -0.09, 0.76, 0.12, 0.09, 0.76, 0.12);
  seg(out, 0.09, 0.76, 0.12, 0.09, 0.67, 0.12);
  seg(out, 0.09, 0.67, 0.12, -0.09, 0.67, 0.12);
  seg(out, -0.09, 0.67, 0.12, -0.09, 0.76, 0.12);
  // Torso & PLSS life-support backpack
  box(out, -0.21, 0.21, 0.02, 0.56, -0.14, 0.14);
  box(out, -0.17, 0.17, 0.08, 0.58, -0.3, -0.14);
  // Left & right arms (shoulder -> elbow -> glove)
  seg(out, -0.21, 0.5, 0, -0.34, 0.28, 0.02);
  seg(out, -0.34, 0.28, 0.02, -0.38, 0.06, 0.06);
  seg(out, 0.21, 0.5, 0, 0.34, 0.28, 0.02);
  seg(out, 0.34, 0.28, 0.02, 0.38, 0.06, 0.06);
  // Left & right legs + boots down to y = -0.875 m (total height = 1.750 m)
  seg(out, -0.11, 0.02, 0, -0.14, -0.44, 0.02);
  seg(out, -0.14, -0.44, 0.02, -0.16, -0.875, 0);
  seg(out, -0.2, -0.875, 0.06, -0.11, -0.875, 0.06);
  seg(out, 0.11, 0.02, 0, 0.14, -0.44, 0.02);
  seg(out, 0.14, -0.44, 0.02, 0.16, -0.875, 0);
  seg(out, 0.11, -0.875, 0.06, 0.2, -0.875, 0.06);
}

function buildBusM(out: number[]): void {
  // 12.0 m long (X) × 3.2 m tall (Y) × 2.55 m wide (Z)
  box(out, -6.0, 6.0, -1.6, 1.6, -1.275, 1.275);
  // Side window beltlines and mullions on both Z faces
  for (const z of [-1.275, 1.275]) {
    seg(out, -5.6, 0.15, z, 5.6, 0.15, z);
    seg(out, -5.6, 1.25, z, 5.6, 1.25, z);
    for (let x = -4.0; x <= 4.0; x += 2.0) {
      seg(out, x, 0.15, z, x, 1.25, z);
    }
    // Front & rear wheel arches (bottom tangent at y = -1.6 m)
    circleXY(out, -3.5, -1.08, z, 0.52, 8);
    circleXY(out, 3.5, -1.08, z, 0.52, 8);
  }
  // Front windshield frame at x = +6.0 m
  seg(out, 6.0, 0.15, -1.1, 6.0, 1.3, -1.1);
  seg(out, 6.0, 1.3, -1.1, 6.0, 1.3, 1.1);
  seg(out, 6.0, 1.3, 1.1, 6.0, 0.15, 1.1);
  seg(out, 6.0, 0.15, 1.1, 6.0, 0.15, -1.1);
}

function buildPitchM(out: number[]): void {
  // 105.0 m along X × 68.0 m along Z in horizontal XZ plane
  rectXZ(out, -52.5, 52.5, -34.0, 34.0);
  // Halfway line & 9.15 m radius center circle
  seg(out, 0, 0, -34.0, 0, 0, 34.0);
  circleXZ(out, 0, 0, 9.15, 24);
  // Both 16.5 m × 40.32 m penalty boxes
  rectXZ(out, -52.5, -36.0, -20.16, 20.16);
  rectXZ(out, 36.0, 52.5, -20.16, 20.16);
  // Both 5.5 m × 18.32 m goal areas
  rectXZ(out, -52.5, -47.0, -9.16, 9.16);
  rectXZ(out, 47.0, 52.5, -9.16, 9.16);
}

export function buildSilhouettePositionsKm(ref: ActiveCompareReferenceId): Float32Array {
  const m: number[] = [];
  if (ref === 'astronaut') buildAstronautM(m);
  else if (ref === 'bus') buildBusM(m);
  else buildPitchM(m);

  const km = new Float32Array(m.length);
  for (let i = 0; i < m.length; i++) km[i] = m[i]! * M_TO_KM;
  return km;
}
