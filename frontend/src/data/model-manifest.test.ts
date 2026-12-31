import { describe, it, expect } from 'vitest';
import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { modelKeyId, validateManifest, MODEL_BUDGET, type ModelManifest, type ModelRow } from './model-manifest.js';
import { modelAppearanceNote, modelCreditSources } from './model-credits.js';

const row = (over: Partial<ModelRow> = {}): ModelRow => ({
  key: { kind: 'norad', norad: '25544' },
  file: '/models/iss.glb',
  sourceUrl: 'https://example.org/iss',
  licence: 'quoted',
  credit: '3D model: NASA',
  logo: 'none found',
  realSizeM: 109,
  realSizeCitation: 'https://example.org/facts',
  nativeLongestM: 1.09,
  poseAxis: [0, 1, 0],
  trianglesBefore: 500_000,
  trianglesAfter: 150_000,
  drawCalls: 12,
  bytesBefore: 9_000_000,
  bytesAfter: 900_000,
  ...over,
});

describe('validateManifest', () => {
  it('accepts a complete row inside budget', () => {
    expect(validateManifest({ version: 1, models: [row()] })).toEqual([]);
  });
  it.each([
    ['licence', { licence: '' }],
    ['credit', { credit: '' }],
    ['realSizeCitation', { realSizeCitation: '' }],
    ['sourceUrl', { sourceUrl: '' }],
  ])('rejects an empty %s', (_, over) => {
    expect(validateManifest({ version: 1, models: [row(over)] }).length).toBeGreaterThan(0);
  });
  it('rejects a breach of each budget including negative or NaN counts', () => {
    expect(validateManifest({ version: 1, models: [row({ trianglesAfter: MODEL_BUDGET.triangles + 1 })] })).not.toEqual([]);
    expect(validateManifest({ version: 1, models: [row({ trianglesAfter: -1 })] })).not.toEqual([]);
    expect(validateManifest({ version: 1, models: [row({ drawCalls: 41 })] })).not.toEqual([]);
    expect(validateManifest({ version: 1, models: [row({ drawCalls: Number.NaN })] })).not.toEqual([]);
    expect(validateManifest({ version: 1, models: [row({ bytesAfter: 3_000_001 })] })).not.toEqual([]);
    expect(validateManifest({ version: 1, models: [row({ bytesAfter: -10 })] })).not.toEqual([]);
    const many = Array.from({ length: 8 }, (_, i) =>
      row({ key: { kind: 'norad', norad: String(i) }, file: `/models/m-${i}.glb`, bytesAfter: 2_600_000 }),
    );
    expect(validateManifest({ version: 1, models: many }).join(' ')).toMatch(/total/);
    // Shared GLB files count once toward the total disk budget.
    const shared = Array.from({ length: 8 }, (_, i) =>
      row({ key: { kind: 'norad', norad: String(i) }, file: '/models/shared.glb', bytesAfter: 2_600_000 }),
    );
    expect(validateManifest({ version: 1, models: shared })).toEqual([]);
  });
  it('rejects a non-unit pose axis, invalid poseTarget, a non-positive size, and a duplicate key', () => {
    expect(validateManifest({ version: 1, models: [row({ poseAxis: [0, 2, 0] })] })).not.toEqual([]);
    expect(validateManifest({ version: 1, models: [row({ poseTarget: 'sun' })] })).toEqual([]);
    expect(validateManifest({ version: 1, models: [row({ poseTarget: 'mars' as unknown as 'sun' })] })).not.toEqual([]);
    expect(validateManifest({ version: 1, models: [row({ realSizeM: 0 })] })).not.toEqual([]);
    expect(validateManifest({ version: 1, models: [row(), row()] })).not.toEqual([]);
  });
});

describe('the shipped manifest', () => {
  const publicDir = resolve(process.cwd(), 'public');
  const m = JSON.parse(readFileSync(resolve(publicDir, 'models/manifest.json'), 'utf8')) as ModelManifest;
  it('is valid', () => expect(validateManifest(m)).toEqual([]));
  it('points Parker Solar Probe heat shield (-Z) and JWST sunshield (-Y) toward the Sun', () => {
    const psp = m.models.find((r) => r.key.kind === 'spacecraft' && r.key.id === 'parker-solar-probe');
    expect(psp?.poseAxis).toEqual([0, 0, -1]);
    expect(psp?.poseTarget).toBe('sun');

    const jwst = m.models.find((r) => r.key.kind === 'spacecraft' && r.key.id === 'jwst');
    expect(jwst?.poseAxis).toEqual([0, -1, 0]);
    expect(jwst?.poseTarget).toBe('sun');
  });
  it('every file exists and its size matches bytesAfter', () => {
    for (const r of m.models) expect(statSync(resolve(publicDir, r.file.replace(/^\//, ''))).size, r.file).toBe(r.bytesAfter);
  });
  it('credit sources list every row credit word for word with its licence and no duplicates', () => {
    const sources = modelCreditSources(m);
    expect(new Set(sources).size).toBe(sources.length);
    for (const r of m.models) {
      expect(sources.some((s) => s.includes(r.credit) && s.includes(r.licence)), modelKeyId(r.key)).toBe(true);
    }
    const grouped = modelCreditSources({
      version: 1,
      models: [
        row({ key: { kind: 'norad', norad: '40482' }, file: '/models/mms.glb' }),
        row({ key: { kind: 'norad', norad: '40483' }, file: '/models/mms.glb' }),
      ],
    });
    expect(grouped[0]).toMatch(/^3D model \(mms\):/);
  });
  it('ASSETS.md records every manifest row id, source URL and licence', () => {
    const assetsMd = readFileSync(resolve(process.cwd(), '..', 'ASSETS.md'), 'utf8');
    for (const r of m.models) {
      const id = modelKeyId(r.key);
      expect(assetsMd, `${id} id`).toContain(id);
      expect(assetsMd, `${id} sourceUrl`).toContain(r.sourceUrl);
      expect(assetsMd, `${id} licence`).toContain(r.licence);
    }
  });
  it('ships Juno, SOHO, DSCOVR, Terra, and Pioneer 11 (44 rows / 35 unique GLBs) with clean Terra textures and sister-craft note', () => {
    expect(m.models).toHaveLength(44);
    expect(new Set(m.models.map((r) => r.file)).size).toBe(35);

    const byId = new Map(m.models.map((r) => [modelKeyId(r.key), r]));
    const juno = byId.get('spacecraft juno');
    const soho = byId.get('spacecraft soho');
    const dscovr = byId.get('spacecraft dscovr');
    const terra = byId.get('norad 25994');
    const p11 = byId.get('spacecraft pioneer-11');

    expect(juno).toMatchObject({ file: '/models/juno.glb', poseAxis: [0, 1, 0], poseTarget: 'sun', realSizeM: 20 });
    expect(soho).toMatchObject({ file: '/models/soho.glb', poseAxis: [0, 0, 1], poseTarget: 'sun', realSizeM: 9.5 });
    expect(dscovr).toMatchObject({ file: '/models/dscovr.glb', poseAxis: [0, 0, 1], poseTarget: 'earth', realSizeM: 3.4 });
    expect(terra).toMatchObject({ file: '/models/terra.glb', poseAxis: [0, -1, 0], realSizeM: 15 });
    expect(p11).toMatchObject({
      file: '/models/pioneer-10.glb',
      poseAxis: [0, 0, 1],
      realSizeM: 8.25,
      sisterNote: 'Pioneer 10 sister-craft model',
    });

    expect(modelAppearanceNote(p11 ?? null)).toContain('Pioneer 10 sister-craft model');
    expect(modelAppearanceNote(p11 ?? null)).toBe(
      '3D model: NASA/JPL/Eyes on the Solar System (Pioneer 10 sister-craft model). Orientation is approximate.',
    );
    expect(modelAppearanceNote(juno ?? null)).toBe(
      '3D model: NASA/JPL-Caltech (NASA 3D Resources). Orientation is approximate.',
    );

    const terraBuf = readFileSync(resolve(publicDir, 'models/terra.glb'));
    const jlen = terraBuf.readUInt32LE(12);
    const terraJson = JSON.parse(terraBuf.subarray(20, 20 + jlen).toString('utf8')) as {
      images?: Array<{ uri?: string }>;
    };
    const externalUris = (terraJson.images ?? []).filter((im) => typeof im.uri === 'string');
    expect(externalUris).toEqual([]);
  });
});
