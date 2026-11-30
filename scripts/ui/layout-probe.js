// scripts/ui/layout-probe.js — Stage B.2's layout probe.
// Paste this function into chrome-devtools evaluate_script on the simulation.
// It measures; it never clicks. Values are CSS px.
() => {
  const vw = innerWidth, vh = innerHeight;
  const coarse = matchMedia('(pointer: coarse)').matches;
  const el = (sel) => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 ? { e, r } : null; };
  const r1 = (n) => Math.round(n * 10) / 10;
  // A control's hit size: its box plus an absolutely positioned ::before/::after that extends it (the 44 px pattern).
  const hit = (e) => {
    const r = e.getBoundingClientRect();
    let padL = 0, padT = 0;
    for (const p of ['::before', '::after']) {
      const s = getComputedStyle(e, p);
      if (s.content !== 'none' && s.position === 'absolute') {
        padL = Math.max(padL, -parseFloat(s.left) || 0);
        padT = Math.max(padT, -parseFloat(s.top) || 0);
      }
    }
    return Math.min(r.width + 2 * padL, r.height + 2 * padT);
  };
  const floor = coarse ? 44 : 24;
  const small = [...document.querySelectorAll('button, a[href], input, [role="button"]')]
    .filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && hit(e) < floor - 0.5; })
    .map((e) => (e.getAttribute('aria-label') || e.textContent || String(e.className)).trim().slice(0, 40));
  const overflow = [...document.querySelectorAll('.telemetry-readout__value, .status-window *, .credit-line *, .time-dock *')]
    .filter((e) => e.scrollWidth > e.clientWidth + 1 && !['auto', 'scroll'].includes(getComputedStyle(e).overflowX))
    .map((e) => `${String(e.className).slice(0, 40)}: ${e.textContent.trim().slice(0, 30)}`);
  const chrome = {
    panel: el('.simulation__panel'), status: el('.status-window__surface') || el('.status-window__chip'),
    centre: el('.simulation__centre'), legend: el('.simulation__legend'), trail: el('.simulation__trail'), sheet: el('.sheet'),
  };
  const names = Object.keys(chrome).filter((k) => chrome[k]);
  const overlaps = [];
  for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) {
    const a = chrome[names[i]], b = chrome[names[j]];
    if (a.e.contains(b.e) || b.e.contains(a.e)) continue;
    const A = a.r, B = b.r;
    if (A.left < B.right - 0.5 && B.left < A.right - 0.5 && A.top < B.bottom - 0.5 && B.top < A.bottom - 0.5) overlaps.push(`${names[i]} x ${names[j]}`);
  }
  const dock = el('.simulation__dock'), credit = el('.credit-line');
  const mid = (x) => x.r.left + x.r.width / 2;
  return {
    viewport: `${vw}x${vh}`, coarse,
    hScroll: document.documentElement.scrollWidth > vw,
    overlaps, overflow, small,
    dockCentreOffset: dock ? r1(mid(dock) - vw / 2) : null,
    creditCentreOffset: credit ? r1(mid(credit) - vw / 2) : null,
    dockCreditDelta: dock && credit ? r1(mid(dock) - mid(credit)) : null,
    legendInsets: chrome.legend ? { right: r1(vw - chrome.legend.r.right), bottom: r1(vh - chrome.legend.r.bottom) } : null,
    statusInsets: chrome.status ? { top: r1(chrome.status.r.top), right: r1(vw - chrome.status.r.right) } : null,
  };
}
