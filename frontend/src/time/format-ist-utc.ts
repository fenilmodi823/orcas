/** India Standard Time (UTC+05:30) has no daylight saving transitions. */
export const IST_OFFSET_MS = 5.5 * 3_600_000;

export interface IstUtcParts {
  /** Primary IST timestamp, e.g. `2026-12-22 16:24:53 IST`. */
  readonly ist: string;
  /** Bracketed UTC equivalent, e.g. `(10:54:53 UTC)` or `(2026-12-22 20:00:00 UTC)` across midnight. */
  readonly utcBracket: string;
  /** Combined string `${ist} ${utcBracket}`. */
  readonly full: string;
}

/**
 * Format an epoch ms timestamp in IST (UTC+05:30) with the UTC equivalent in
 * brackets. Includes the UTC date inside the brackets whenever IST has crossed
 * midnight ahead of UTC so the date is never ambiguous.
 */
export function formatIstParts(ms: number): IstUtcParts {
  const istIso = new Date(ms + IST_OFFSET_MS).toISOString();
  const utcIso = new Date(ms).toISOString();
  const istDate = istIso.slice(0, 10);
  const istTime = istIso.slice(11, 19);
  const utcDate = utcIso.slice(0, 10);
  const utcTime = utcIso.slice(11, 19);

  const ist = `${istDate} ${istTime} IST`;
  const utcBracket = istDate === utcDate ? `(${utcTime} UTC)` : `(${utcDate} ${utcTime} UTC)`;
  return { ist, utcBracket, full: `${ist} ${utcBracket}` };
}

/** Full timestamp in IST with bracketed UTC: `YYYY-MM-DD HH:MM:SS IST (HH:MM:SS UTC)`. */
export function formatIstWithUtc(ms: number): string {
  return formatIstParts(ms).full;
}

/**
 * Compact epoch format for StatusPill: omits the IST date when `nowMs` is
 * omitted or falls on the same IST calendar day; always shows UTC in brackets.
 */
export function formatIstEpochWithUtc(ms: number, nowMs?: number): string {
  const istIso = new Date(ms + IST_OFFSET_MS).toISOString();
  const utcIso = new Date(ms).toISOString();
  const istDate = istIso.slice(0, 10);
  const istTime = istIso.slice(11, 19);
  const utcDate = utcIso.slice(0, 10);
  const utcTime = utcIso.slice(11, 19);

  const sameIstDay =
    nowMs === undefined || istDate === new Date(nowMs + IST_OFFSET_MS).toISOString().slice(0, 10);
  const ist = sameIstDay ? `${istTime} IST` : `${istDate} ${istTime} IST`;
  const utcBracket = istDate === utcDate ? `(${utcTime} UTC)` : `(${utcDate} ${utcTime} UTC)`;
  return `${ist} ${utcBracket}`;
}

/** Compact pass window in IST with bracketed UTC: `HH:MM → HH:MM IST (HH:MM–HH:MM UTC)`. */
export function formatIstPassRange(aosMs: number, losMs: number): string {
  const aosIst = new Date(aosMs + IST_OFFSET_MS).toISOString().slice(11, 16);
  const losIst = new Date(losMs + IST_OFFSET_MS).toISOString().slice(11, 16);
  const aosUtc = new Date(aosMs).toISOString().slice(11, 16);
  const losUtc = new Date(losMs).toISOString().slice(11, 16);
  return `${aosIst} → ${losIst} IST (${aosUtc}–${losUtc} UTC)`;
}

/** Short 1-line epoch for the narrow phone status chip: `HH:MM IST` today, `MM-DD HH:MM IST` older. */
export function formatCompactIstChip(ms: number, nowMs?: number): string {
  const istIso = new Date(ms + IST_OFFSET_MS).toISOString();
  const istDate = istIso.slice(0, 10);
  const hm = istIso.slice(11, 16);
  const sameIstDay =
    nowMs === undefined || istDate === new Date(nowMs + IST_OFFSET_MS).toISOString().slice(0, 10);
  return sameIstDay ? `${hm} IST` : `${istDate.slice(5)} ${hm} IST`;
}

/** Compact clock for narrow phone minimized TimeDock pill: `HH:MM:SS IST (HH:MM UTC)`. */
export function formatCompactIstMini(ms: number): { readonly ist: string; readonly utcBracket: string } {
  const istTime = new Date(ms + IST_OFFSET_MS).toISOString().slice(11, 19);
  const utcHm = new Date(ms).toISOString().slice(11, 16);
  return { ist: `${istTime} IST`, utcBracket: `(${utcHm} UTC)` };
}
