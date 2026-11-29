import { describe, expect, it } from 'vitest';
import { computeKeyIndicators, inPeriod, monthBounds, type IndicatorRow } from './keyIndicators';

const row = (p: Partial<IndicatorRow>): IndicatorRow => ({ date: '2026-11-10', client: 'A', revenue: 0, cost: null, km: null, ...p });

describe('indicateurs clés communs', () => {
  it('calcule coût et prix au km, marge et marge par client', () => {
    const k = computeKeyIndicators([
      row({ client: 'A', revenue: 1000, cost: 800, km: 500 }),
      row({ client: 'A', revenue: 500, cost: 600, km: 250 }),
      row({ client: 'B', revenue: 300, cost: null, km: 100 }),
    ]);
    expect(k.count).toBe(3);
    expect(k.revenue).toBe(1800);
    expect(k.costPerKm).toBeCloseTo(1400 / 750, 6);
    expect(k.revenuePerKm).toBeCloseTo(1800 / 850, 6);
    expect(k.margin).toBe(100); // B n'a pas de coût : hors marge
    expect(k.marginRate).toBeCloseTo(100 / 1500, 6);
    expect(k.clients[0]).toMatchObject({ client: 'A', count: 2, revenue: 1500, margin: 100 });
    expect(k.clients[1]).toMatchObject({ client: 'B', margin: null, marginRate: null });
  });

  it('ne montre pas un indicateur sans donnée', () => {
    const k = computeKeyIndicators([row({ revenue: 100 })]);
    expect(k.costPerKm).toBeNull();
    expect(k.margin).toBeNull();
    expect(k.emptyKmRate).toBeNull();
    expect(k.fillRate).toBeNull();
    expect(k.punctuality).toBeNull();
  });

  it('km à vide, remplissage et ponctualité', () => {
    const k = computeKeyIndicators([
      row({ km: 300, emptyKm: 100, loadRatio: 0.5, onTime: true }),
      row({ km: 100, emptyKm: 0, loadRatio: 1.4, onTime: false }),
      row({ km: 50, onTime: null }),
    ]);
    expect(k.emptyKmRate).toBeCloseTo(100 / 500, 6);
    expect(k.fillRate).toBeCloseTo(0.75, 6); // 1,4 plafonné à 1
    expect(k.punctuality).toBe(0.5);
    expect(k.punctualitySample).toBe(2);
  });

  it('taux de livraison au premier passage', () => {
    const k = computeKeyIndicators([
      { date: '2026-11-02', client: 'A', revenue: 100, cost: null, km: null, stopsDelivered: 18, stopsFailed: 2 },
      { date: '2026-11-03', client: 'A', revenue: 100, cost: null, km: null, stopsDelivered: 10, stopsFailed: 0 },
      { date: '2026-11-04', client: 'B', revenue: 100, cost: null, km: null },
    ]);
    expect(k.deliverySample).toBe(30);
    expect(k.deliveryRate).toBeCloseTo(28 / 30);
    expect(computeKeyIndicators([{ date: '2026-11-04', client: 'B', revenue: 1, cost: null, km: null }]).deliveryRate).toBeNull();
  });

  it('bornes du mois et filtre de période', () => {
    const b = monthBounds(new Date(2026, 1, 10));
    expect(b.start).toBe('2026-02-01');
    expect(b.end).toBe('2026-02-28');
    expect(inPeriod([{ date: '2026-02-28' }, { date: '2026-03-01' }], b.start, b.end)).toHaveLength(1);
  });
});
