import { Circle, Diamond, Square, Triangle, X } from 'lucide-react';
import type { FilterClass } from '../state/selection-store.js';

export const ORBIT_CLASS_ROWS: readonly {
  readonly key: FilterClass;
  readonly label: string;
  readonly Icon: typeof Circle;
  readonly colorVar: string;
}[] = [
  { key: 'leo', label: 'LEO', Icon: Circle, colorVar: 'var(--leo)' },
  { key: 'meo', label: 'MEO', Icon: Diamond, colorVar: 'var(--meo)' },
  { key: 'geo', label: 'GEO', Icon: Square, colorVar: 'var(--geo)' },
  { key: 'heo', label: 'HEO', Icon: Triangle, colorVar: 'var(--heo)' },
  { key: 'debris', label: 'Debris', Icon: X, colorVar: 'var(--debris)' },
];
