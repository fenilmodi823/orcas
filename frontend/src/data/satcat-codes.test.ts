import { describe, expect, it } from 'vitest';
import { decodeLaunchSite, decodeOpsStatus, decodeOwner } from './satcat-codes.js';

describe('decodeOwner', () => {
  it('decodes standard CelesTrak owner codes', () => {
    expect(decodeOwner('US')).toBe('United States (US)');
    expect(decodeOwner('CIS')).toBe('Russia / CIS (CIS)');
    expect(decodeOwner('PRC')).toBe('China (PRC)');
    expect(decodeOwner('ISS')).toBe('International Space Station (ISS)');
    expect(decodeOwner('ESA')).toBe('European Space Agency (ESA)');
    expect(decodeOwner('IND')).toBe('India (IND)');
    expect(decodeOwner('JPN')).toBe('Japan (JPN)');
    expect(decodeOwner('FR')).toBe('France (FR)');
    expect(decodeOwner('UK')).toBe('United Kingdom (UK)');
    expect(decodeOwner('GER')).toBe('Germany (GER)');
    expect(decodeOwner('CA')).toBe('Canada (CA)');
    expect(decodeOwner('IT')).toBe('Italy (IT)');
    expect(decodeOwner('KOR')).toBe('South Korea (KOR)');
    expect(decodeOwner('AUS')).toBe('Australia (AUS)');
    expect(decodeOwner('BRAZ')).toBe('Brazil (BRAZ)');
    expect(decodeOwner('ISRA')).toBe('Israel (ISRA)');
    expect(decodeOwner('ITSO')).toBe('Intelsat (ITSO)');
    expect(decodeOwner('SES')).toBe('SES (SES)');
    expect(decodeOwner('EUTE')).toBe('Eutelsat (EUTE)');
    expect(decodeOwner('IM')).toBe('Inmarsat (IM)');
    expect(decodeOwner('EUME')).toBe('EUMETSAT (EUME)');
    expect(decodeOwner('GLOB')).toBe('Globalstar (GLOB)');
    expect(decodeOwner('ORBM')).toBe('Orbcomm (ORBM)');
    expect(decodeOwner('SEAL')).toBe('Sea Launch (SEAL)');
    expect(decodeOwner('SPN')).toBe('Spain (SPN)');
    expect(decodeOwner('SWED')).toBe('Sweden (SWED)');
    expect(decodeOwner('TURK')).toBe('Turkey (TURK)');
    expect(decodeOwner('UAE')).toBe('United Arab Emirates (UAE)');
    expect(decodeOwner('SAUD')).toBe('Saudi Arabia (SAUD)');
    expect(decodeOwner('ARGN')).toBe('Argentina (ARGN)');
    expect(decodeOwner('MEX')).toBe('Mexico (MEX)');
    expect(decodeOwner('NOR')).toBe('Norway (NOR)');
    expect(decodeOwner('NETH')).toBe('Netherlands (NETH)');
    expect(decodeOwner('SWIS')).toBe('Switzerland (SWIS)');
    expect(decodeOwner('BEL')).toBe('Belgium (BEL)');
    expect(decodeOwner('LUXE')).toBe('Luxembourg (LUXE)');
    expect(decodeOwner('FIN')).toBe('Finland (FIN)');
    expect(decodeOwner('NZ')).toBe('New Zealand (NZ)');
    expect(decodeOwner('SING')).toBe('Singapore (SING)');
    expect(decodeOwner('INDO')).toBe('Indonesia (INDO)');
    expect(decodeOwner('THAI')).toBe('Thailand (THAI)');
    expect(decodeOwner('TAIW')).toBe('Taiwan (TAIW)');
    expect(decodeOwner('IRAN')).toBe('Iran (IRAN)');
    expect(decodeOwner('NKOR')).toBe('North Korea (NKOR)');
    expect(decodeOwner('TBD')).toBe('To be determined (TBD)');
  });

  it('trims whitespace and passes through unknown owner codes verbatim', () => {
    expect(decodeOwner('  US  ')).toBe('United States (US)');
    expect(decodeOwner('  ACME  ')).toBe('ACME');
    expect(decodeOwner('UNKN')).toBe('UNKN');
  });
});

describe('decodeLaunchSite', () => {
  it('decodes standard CelesTrak launch site codes', () => {
    expect(decodeLaunchSite('AFETR')).toBe('Cape Canaveral / Kennedy, FL');
    expect(decodeLaunchSite('AFWTR')).toBe('Vandenberg SFB, CA');
    expect(decodeLaunchSite('TYMSC')).toBe('Baikonur Cosmodrome, Kazakhstan');
    expect(decodeLaunchSite('PLMSC')).toBe('Plesetsk Cosmodrome, Russia');
    expect(decodeLaunchSite('VOSTO')).toBe('Vostochny Cosmodrome, Russia');
    expect(decodeLaunchSite('FRGUI')).toBe('Guiana Space Centre, Kourou');
    expect(decodeLaunchSite('SRILR')).toBe('Satish Dhawan Space Centre, India');
    expect(decodeLaunchSite('JSC')).toBe('Jiuquan Satellite Launch Center, China');
    expect(decodeLaunchSite('XSC')).toBe('Xichang Satellite Launch Center, China');
    expect(decodeLaunchSite('TSC')).toBe('Taiyuan Satellite Launch Center, China');
    expect(decodeLaunchSite('WSC')).toBe('Wenchang Space Launch Site, China');
    expect(decodeLaunchSite('TNSTA')).toBe('Tanegashima Space Center, Japan');
    expect(decodeLaunchSite('USC')).toBe('Uchinoura Space Center, Japan');
    expect(decodeLaunchSite('WLPIS')).toBe('Wallops Flight Facility, VA');
    expect(decodeLaunchSite('MAHIA')).toBe('Rocket Lab LC-1, Mahia, NZ');
    expect(decodeLaunchSite('KODAK')).toBe('Pacific Spaceport Complex, Alaska');
    expect(decodeLaunchSite('KSCUT')).toBe('Kapustin Yar, Russia');
    expect(decodeLaunchSite('OREN')).toBe('Dombarovsky / Yasny, Russia');
    expect(decodeLaunchSite('SVOB')).toBe('Svobodny Cosmodrome, Russia');
    expect(decodeLaunchSite('SEAL')).toBe('Odyssey Ocean Platform (Sea Launch)');
    expect(decodeLaunchSite('SNMLP')).toBe('Broglio Space Centre, Kenya');
    expect(decodeLaunchSite('YAVNE')).toBe('Palmachim Airbase, Israel');
    expect(decodeLaunchSite('SEM')).toBe('Semnan Space Center, Iran');
    expect(decodeLaunchSite('NARO')).toBe('Naro Space Center, South Korea');
    expect(decodeLaunchSite('STARG')).toBe('Stargazer L-1011 Air Launch');
    expect(decodeLaunchSite('KWAJL')).toBe('Kwajalein Atoll, Marshall Islands');
  });

  it('trims whitespace and passes through unknown launch site codes verbatim', () => {
    expect(decodeLaunchSite(' TYMSC ')).toBe('Baikonur Cosmodrome, Kazakhstan');
    expect(decodeLaunchSite(' CUSTOM ')).toBe('CUSTOM');
  });
});

describe('decodeOpsStatus', () => {
  it('decodes official CelesTrak operational status codes', () => {
    expect(decodeOpsStatus('+')).toBe('Operational');
    expect(decodeOpsStatus('-')).toBe('Nonoperational');
    expect(decodeOpsStatus('P')).toBe('Partially operational');
    expect(decodeOpsStatus('B')).toBe('Backup / Standby');
    expect(decodeOpsStatus('S')).toBe('Spare');
    expect(decodeOpsStatus('X')).toBe('Extended mission');
    expect(decodeOpsStatus('D')).toBe('Decayed');
    expect(decodeOpsStatus('?')).toBe('Unknown');
  });

  it('trims whitespace and passes through unknown status codes verbatim', () => {
    expect(decodeOpsStatus(' + ')).toBe('Operational');
    expect(decodeOpsStatus(' Z ')).toBe('Z');
  });
});
