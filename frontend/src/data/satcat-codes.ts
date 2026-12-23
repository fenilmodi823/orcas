/**
 * Decoders for CelesTrak / Space-Track SATCAT categorical codes.
 * Unknown codes pass through verbatim after trimming — never invent a mapping
 * for an undocumented code (RA14.D8).
 */

const OWNER_LABELS: Readonly<Record<string, string>> = {
  US: 'United States (US)',
  CIS: 'Russia / CIS (CIS)',
  PRC: 'China (PRC)',
  ISS: 'International Space Station (ISS)',
  ESA: 'European Space Agency (ESA)',
  IND: 'India (IND)',
  JPN: 'Japan (JPN)',
  FR: 'France (FR)',
  UK: 'United Kingdom (UK)',
  GER: 'Germany (GER)',
  CA: 'Canada (CA)',
  IT: 'Italy (IT)',
  KOR: 'South Korea (KOR)',
  AUS: 'Australia (AUS)',
  BRAZ: 'Brazil (BRAZ)',
  ISRA: 'Israel (ISRA)',
  ITSO: 'Intelsat (ITSO)',
  SES: 'SES (SES)',
  EUTE: 'Eutelsat (EUTE)',
  IM: 'Inmarsat (IM)',
  EUME: 'EUMETSAT (EUME)',
  GLOB: 'Globalstar (GLOB)',
  ORBM: 'Orbcomm (ORBM)',
  SEAL: 'Sea Launch (SEAL)',
  SPN: 'Spain (SPN)',
  SWED: 'Sweden (SWED)',
  TURK: 'Turkey (TURK)',
  UAE: 'United Arab Emirates (UAE)',
  SAUD: 'Saudi Arabia (SAUD)',
  ARGN: 'Argentina (ARGN)',
  MEX: 'Mexico (MEX)',
  NOR: 'Norway (NOR)',
  NETH: 'Netherlands (NETH)',
  SWIS: 'Switzerland (SWIS)',
  BEL: 'Belgium (BEL)',
  LUXE: 'Luxembourg (LUXE)',
  FIN: 'Finland (FIN)',
  NZ: 'New Zealand (NZ)',
  SING: 'Singapore (SING)',
  INDO: 'Indonesia (INDO)',
  THAI: 'Thailand (THAI)',
  TAIW: 'Taiwan (TAIW)',
  IRAN: 'Iran (IRAN)',
  NKOR: 'North Korea (NKOR)',
  TBD: 'To be determined (TBD)',
};

const LAUNCH_SITE_LABELS: Readonly<Record<string, string>> = {
  AFETR: 'Cape Canaveral / Kennedy, FL',
  AFWTR: 'Vandenberg SFB, CA',
  TYMSC: 'Baikonur Cosmodrome, Kazakhstan',
  PLMSC: 'Plesetsk Cosmodrome, Russia',
  VOSTO: 'Vostochny Cosmodrome, Russia',
  FRGUI: 'Guiana Space Centre, Kourou',
  SRILR: 'Satish Dhawan Space Centre, India',
  JSC: 'Jiuquan Satellite Launch Center, China',
  XSC: 'Xichang Satellite Launch Center, China',
  TSC: 'Taiyuan Satellite Launch Center, China',
  WSC: 'Wenchang Space Launch Site, China',
  TNSTA: 'Tanegashima Space Center, Japan',
  USC: 'Uchinoura Space Center, Japan',
  WLPIS: 'Wallops Flight Facility, VA',
  MAHIA: 'Rocket Lab LC-1, Mahia, NZ',
  KODAK: 'Pacific Spaceport Complex, Alaska',
  KSCUT: 'Kapustin Yar, Russia',
  OREN: 'Dombarovsky / Yasny, Russia',
  SVOB: 'Svobodny Cosmodrome, Russia',
  SEAL: 'Odyssey Ocean Platform (Sea Launch)',
  SNMLP: 'Broglio Space Centre, Kenya',
  YAVNE: 'Palmachim Airbase, Israel',
  SEM: 'Semnan Space Center, Iran',
  NARO: 'Naro Space Center, South Korea',
  STARG: 'Stargazer L-1011 Air Launch',
  KWAJL: 'Kwajalein Atoll, Marshall Islands',
};

const OPS_STATUS_LABELS: Readonly<Record<string, string>> = {
  '+': 'Operational',
  '-': 'Nonoperational',
  P: 'Partially operational',
  B: 'Backup / Standby',
  S: 'Spare',
  X: 'Extended mission',
  D: 'Decayed',
  '?': 'Unknown',
};

function decodeCode(table: Readonly<Record<string, string>>, code: string): string {
  const trimmed = code.trim();
  if (!trimmed) return trimmed;
  if (Object.hasOwn(table, trimmed)) {
    const exact = table[trimmed];
    if (exact !== undefined) return exact;
  }
  const upper = trimmed.toUpperCase();
  if (Object.hasOwn(table, upper)) {
    const mapped = table[upper];
    if (mapped !== undefined) return mapped;
  }
  return trimmed;
}

/** Decode a CelesTrak SATCAT owner/country code, or return it verbatim if unknown. */
export function decodeOwner(code: string): string {
  return decodeCode(OWNER_LABELS, code);
}

/** Decode a CelesTrak SATCAT launch site code, or return it verbatim if unknown. */
export function decodeLaunchSite(code: string): string {
  return decodeCode(LAUNCH_SITE_LABELS, code);
}

/** Decode an official CelesTrak SATCAT ops status code, or return it verbatim if unknown. */
export function decodeOpsStatus(code: string): string {
  return decodeCode(OPS_STATUS_LABELS, code);
}
