import { describe, expect, it } from 'vitest';
import { drivenKmByDay, planningToIndicatorRows, tourOnTime } from './useKeyIndicatorRows';

describe('planning OptiFlow → indicateurs clés', () => {
  it('prend le forfait de la tournée, son coût et ses km ; nom du client', () => {
    const rows = planningToIndicatorRows(
      [{ planning_date: '2026-11-03', client_id: 'c1', saved_tour_id: 't1', status: 'planned' },
       { planning_date: '2026-11-04', client_id: 'c1', saved_tour_id: null, status: 'cancelled' }],
      [{ id: 't1', client_id: 'c1', distance_km: 320, fixed_price: 650, revenue: 600, total_cost: 480 }],
      [{ trip_date: '2026-11-05', client_id: null, distance_km: 100, revenue: 250, total_cost: 0, status: null }],
      [{ id: 'c1', name: 'Jean', company: 'Transports Garonne' }],
    );
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ client: 'Transports Garonne', revenue: 650, cost: 480, km: 320 });
    expect(rows[1]).toMatchObject({ client: '', revenue: 250, cost: null, km: 100 });
  });

  it('ponctualité : terminée au plus tard 15 min après la fin prévue', () => {
    const end = (h: number, m: number) => new Date(2026, 10, 3, h, m).toISOString();
    expect(tourOnTime({ planning_date: '2026-11-03', end_time: '17:00', completed_at: end(17, 10) })).toBe(true);
    expect(tourOnTime({ planning_date: '2026-11-03', end_time: '17:00', completed_at: end(17, 30) })).toBe(false);
    expect(tourOnTime({ planning_date: '2026-11-03', end_time: null, completed_at: end(17, 0) })).toBeNull();
  });

  it('km à vide : compteur du pointage moins les km des tournées du jour', () => {
    const clocks = [
      { driver_id: 'd1', work_date: '2026-11-03', kind: 'start', odometer: 100000 },
      { driver_id: 'd1', work_date: '2026-11-03', kind: 'end', odometer: 100400 },
      { driver_id: 'd2', work_date: '2026-11-03', kind: 'start', odometer: 5000 },
    ];
    expect(drivenKmByDay(clocks).get('d1|2026-11-03')).toBe(400);
    expect(drivenKmByDay(clocks).has('d2|2026-11-03')).toBe(false);
    const rows = planningToIndicatorRows(
      [{ planning_date: '2026-11-03', client_id: null, saved_tour_id: 't1', status: 'completed', driver_id: 'd1' },
       { planning_date: '2026-11-03', client_id: null, saved_tour_id: 't1', status: 'completed', driver_id: 'd2' }],
      [{ id: 't1', client_id: null, distance_km: 320, fixed_price: 650, revenue: null, total_cost: null }],
      [], [], clocks,
    );
    expect(rows[0].emptyKm).toBe(80);
    expect(rows[1].emptyKm).toBeNull();
  });
});
