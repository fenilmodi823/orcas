import { formatIstEpochWithUtc } from '../time/format-ist-utc.js';

function ageWords(ms: number): string {
  const days = Math.floor(ms / 86_400_000);
  if (days >= 1) return `${days} ${days === 1 ? 'day' : 'days'} old`;
  const hours = Math.max(1, Math.floor(ms / 3_600_000));
  return `${hours} ${hours === 1 ? 'hour' : 'hours'} old`;
}

/** The header's epoch (Stage B §5.3): a label, the epoch in IST (UTC), and when stale its age in words. */
export function epochWords(epoch: Date, nowMs: number | undefined, stale: boolean): { label: string; value: string; age: string | null } {
  return {
    label: 'Elements as of',
    value: formatIstEpochWithUtc(epoch.getTime(), nowMs),
    age: stale && nowMs !== undefined ? ageWords(nowMs - epoch.getTime()) : null,
  };
}
