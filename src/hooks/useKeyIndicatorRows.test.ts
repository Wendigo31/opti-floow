import { describe, expect, it } from 'vitest';
import { planningToIndicatorRows } from './useKeyIndicatorRows';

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
});
