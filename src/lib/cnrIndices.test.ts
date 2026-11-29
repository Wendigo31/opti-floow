// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { cnrMonthLabel, fetchCnrIndices, latestCnr, type CnrData } from './cnrIndices';

const data: CnrData = {
  source: 'https://www.cnr.fr',
  updated: '2026-11-29',
  series: { trm: { label: 'TRM', values: { '2026-09': 282.12, '2026-10': 288.1, 'note': 1 } } },
};

describe('indices CNR gazole', () => {
  it('prend le dernier mois publié de la série', () => {
    expect(latestCnr(data, 'trm')).toMatchObject({ month: '2026-10', value: 288.1 });
    expect(latestCnr(data, 'trm75')).toBeNull();
    expect(latestCnr(null, 'trm')).toBeNull();
  });
  it('libellé du mois en français', () => {
    expect(cnrMonthLabel('2026-10')).toBe('octobre 2026');
  });
  it('lit le fichier et garde une copie 6 h', async () => {
    localStorage.clear();
    const fetcher = vi.fn().mockResolvedValue({ ok: true, json: async () => data });
    expect(await fetchCnrIndices(fetcher as unknown as typeof fetch)).toEqual(data);
    expect(await fetchCnrIndices(fetcher as unknown as typeof fetch)).toEqual(data);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it('null si le fichier est injoignable', async () => {
    localStorage.clear();
    const fetcher = vi.fn().mockRejectedValue(new Error('hors ligne'));
    expect(await fetchCnrIndices(fetcher as unknown as typeof fetch)).toBeNull();
  });
});
