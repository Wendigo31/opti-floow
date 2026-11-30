import { describe, expect, it } from 'vitest';
import { emptyKmCsv, legsToEmptyKm, summarizeEmptyKm } from './emptyKm';

describe('km à vide', () => {
  it('regroupe par conducteur et véhicule', () => {
    const { lines, total } = summarizeEmptyKm([
      { date: '2026-11-02', driver: 'Marc', vehicle: 'AB-123-CD', loadedKm: 300, emptyKm: 60 },
      { date: '2026-11-03', driver: 'Marc', vehicle: 'AB-123-CD', loadedKm: 200, emptyKm: 40 },
      { date: '2026-11-03', driver: 'Léa', vehicle: 'EF-456-GH', loadedKm: 400, emptyKm: 10 },
      { date: '2026-11-04', driver: 'Léa', vehicle: 'EF-456-GH', loadedKm: null, emptyKm: null },
    ]);
    expect(lines[0]).toMatchObject({ driver: 'Marc', days: 2, loadedKm: 500, emptyKm: 100 });
    expect(lines[0].emptyRate).toBeCloseTo(100 / 600);
    expect(total).toMatchObject({ days: 3, loadedKm: 900, emptyKm: 110 });
  });

  it('affrètements successifs du même véhicule', () => {
    const m = legsToEmptyKm([
      { id: 'a', vehicle: 'V1', driver: 'Marc', date: '2026-11-02', at: '2026-11-02T08:00', start: 1000, end: 1300 },
      { id: 'b', vehicle: 'V1', driver: 'Marc', date: '2026-11-02', at: '2026-11-02T14:00', start: 1350, end: 1500 },
      { id: 'c', vehicle: 'V1', driver: 'Marc', date: '2026-11-03', at: '2026-11-03T08:00', start: 900, end: 1000 },
    ]);
    expect(m.get('a')).toMatchObject({ loadedKm: 300, emptyKm: null });
    expect(m.get('b')).toMatchObject({ loadedKm: 150, emptyKm: 50 });
    expect(m.get('c')?.emptyKm).toBeNull();
  });

  it('export CSV pour Excel', () => {
    const csv = emptyKmCsv([{ date: '2026-11-02', driver: 'Marc', vehicle: 'AB-123-CD', loadedKm: 300, emptyKm: 60 }], 'novembre 2026');
    expect(csv.startsWith('﻿Km à vide — novembre 2026')).toBe(true);
    expect(csv).toContain('Marc;AB-123-CD;1;300;60;16,7 %');
    expect(csv).toContain('02/11/2026;Marc;AB-123-CD;300;60');
  });
});
