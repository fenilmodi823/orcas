import { formatIstWithUtc } from '../time/format-ist-utc.js';
import { dataAsOf, isPastPublishedWindow, isStaticSite, presentMs } from '../data/site-mode.js';
import './SiteNotices.css';

function StaleNotice({ nowMs }: { nowMs: number }) {
  const asOf = dataAsOf();
  if (!isStaticSite() || asOf === null || !isPastPublishedWindow(nowMs)) return null;
  return (
    <p className="site-notice" role="status">
      This site’s orbit data covers up to <span className="site-notice__num">{formatIstWithUtc(presentMs(nowMs))}</span>{' '}
      (data as of <span className="site-notice__num">{formatIstWithUtc(asOf)}</span>).
    </p>
  );
}

/** Lines only the public site needs (spec §4–§5). Each says what is true, once. */
export function SiteNotices({ nowMs }: { nowMs: number }) {
  return (
    <>
      <StaleNotice nowMs={nowMs} />
    </>
  );
}
