/**
 * Tournées du planning et trajets enregistrés d'une période → lignes des indicateurs
 * clés communs (src/lib/keyIndicators.ts). Prix et coût : ceux de la tournée
 * enregistrée (forfait ou chiffre d'affaires, coût total) ou du trajet.
 * Km à vide, remplissage et ponctualité ne sont pas encore suivis dans OptiFlow.
 */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useLicenseContext } from '@/context/LicenseContext';
import type { IndicatorRow } from '@/lib/keyIndicators';

type Res<T> = { data: T | null; error: { message: string } | null };
type Q<T> = {
  select: (c: string) => Q<T>;
  eq: (k: string, v: string) => Q<T>;
  neq: (k: string, v: string) => Q<T>;
  gte: (k: string, v: string) => Q<T>;
  lte: (k: string, v: string) => Q<T>;
  in: (k: string, v: string[]) => Q<T>;
} & Promise<Res<T>>;
const from = <T,>(t: string) => (supabase as unknown as { from: (t: string) => Q<T> }).from(t);

interface PlanRow { planning_date: string; client_id: string | null; saved_tour_id: string | null; status: string }
interface TourRow { id: string; client_id: string | null; distance_km: number | null; fixed_price: number | null; revenue: number | null; total_cost: number | null }
interface TripRow { trip_date: string; client_id: string | null; distance_km: number | null; revenue: number | null; total_cost: number | null; status: string | null }
interface ClientRow { id: string; name: string | null; company: string | null }

const n = (v: unknown) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));

export function planningToIndicatorRows(plan: PlanRow[], tours: TourRow[], trips: TripRow[], clients: ClientRow[]): IndicatorRow[] {
  const tourById = new Map(tours.map((t) => [t.id, t]));
  const clientName = new Map(clients.map((c) => [c.id, c.company || c.name || '']));
  const rows: IndicatorRow[] = [];
  for (const p of plan) {
    if (p.status === 'cancelled') continue;
    const t = p.saved_tour_id ? tourById.get(p.saved_tour_id) : undefined;
    const price = t ? n(t.fixed_price) || n(t.revenue) || 0 : 0;
    const cost = t ? n(t.total_cost) : null;
    rows.push({
      date: p.planning_date,
      client: clientName.get(p.client_id || t?.client_id || '') || '',
      revenue: price,
      cost: cost != null && cost > 0 ? cost : null,
      km: t ? n(t.distance_km) : null,
    });
  }
  for (const t of trips) {
    if (t.status === 'cancelled') continue;
    const cost = n(t.total_cost);
    rows.push({
      date: t.trip_date,
      client: clientName.get(t.client_id || '') || '',
      revenue: n(t.revenue) ?? 0,
      cost: cost != null && cost > 0 ? cost : null,
      km: n(t.distance_km),
    });
  }
  return rows;
}

export function useKeyIndicatorRows(start: string, end: string) {
  const { licenseId } = useLicenseContext();
  return useQuery({
    queryKey: ['key-indicator-rows', licenseId, start, end],
    enabled: !!licenseId,
    staleTime: 60_000,
    queryFn: async (): Promise<IndicatorRow[]> => {
      const lid = licenseId as string;
      const [plan, trips, clients] = await Promise.all([
        from<PlanRow[]>('planning_entries').select('planning_date, client_id, saved_tour_id, status')
          .eq('license_id', lid).neq('status', 'cancelled').gte('planning_date', start).lte('planning_date', end),
        from<TripRow[]>('trips').select('trip_date, client_id, distance_km, revenue, total_cost, status')
          .eq('license_id', lid).gte('trip_date', start).lte('trip_date', end),
        from<ClientRow[]>('clients').select('id, name, company').eq('license_id', lid),
      ]);
      const planRows = plan.data ?? [];
      const ids = [...new Set(planRows.map((p) => p.saved_tour_id).filter(Boolean))] as string[];
      const tours = ids.length
        ? ((await from<TourRow[]>('saved_tours').select('id, client_id, distance_km, fixed_price, revenue, total_cost').in('id', ids)).data ?? [])
        : [];
      return planningToIndicatorRows(planRows, tours, trips.data ?? [], clients.data ?? []);
    },
  });
}
