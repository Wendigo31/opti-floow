/**
 * Tournées du planning et trajets enregistrés d'une période → lignes des indicateurs
 * clés communs (src/lib/keyIndicators.ts). Prix et coût : ceux de la tournée
 * enregistrée (forfait ou chiffre d'affaires, coût total) ou du trajet.
 * Ponctualité : tournée terminée dans l'appli conducteur au plus tard 15 min après l'heure
 * de fin prévue. Km à vide : compteur relevé au pointage (début / fin de journée) moins
 * les km des tournées du conducteur ce jour-là. Le remplissage n'est pas suivi.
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

interface PlanRow { planning_date: string; client_id: string | null; saved_tour_id: string | null; status: string; driver_id?: string | null; end_time?: string | null; completed_at?: string | null }
interface ClockRow { driver_id: string; work_date: string; kind: string; odometer: number | null }
interface TourRow { id: string; client_id: string | null; distance_km: number | null; fixed_price: number | null; revenue: number | null; total_cost: number | null }
interface TripRow { trip_date: string; client_id: string | null; distance_km: number | null; revenue: number | null; total_cost: number | null; status: string | null }
interface ClientRow { id: string; name: string | null; company: string | null }

const n = (v: unknown) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));

/** Terminée au plus tard 15 min après l'heure de fin prévue (heure locale du jour planifié). */
export function tourOnTime(p: Pick<PlanRow, 'planning_date' | 'end_time' | 'completed_at'>): boolean | null {
  if (!p.completed_at || !p.end_time || !/^\d{1,2}:\d{2}/.test(p.end_time)) return null;
  const [h, m] = p.end_time.split(':').map(Number);
  const planned = new Date(`${p.planning_date}T00:00:00`);
  planned.setHours(h, m + 15, 0, 0);
  const done = Date.parse(p.completed_at);
  return Number.isFinite(done) ? done <= planned.getTime() : null;
}

/** Km parcourus par conducteur et par jour, d'après le compteur relevé au pointage. */
export function drivenKmByDay(clocks: ClockRow[]): Map<string, number> {
  const span = new Map<string, { min: number; max: number; n: number }>();
  for (const c of clocks) {
    if (c.odometer == null || !Number.isFinite(Number(c.odometer))) continue;
    const k = `${c.driver_id}|${c.work_date}`;
    const v = Number(c.odometer);
    const cur = span.get(k) ?? { min: v, max: v, n: 0 };
    cur.min = Math.min(cur.min, v); cur.max = Math.max(cur.max, v); cur.n += 1;
    span.set(k, cur);
  }
  const out = new Map<string, number>();
  // Moins de 2 relevés ou écart aberrant (> 1 500 km) : non mesurable.
  for (const [k, v] of span) if (v.n >= 2 && v.max - v.min > 0 && v.max - v.min <= 1500) out.set(k, v.max - v.min);
  return out;
}

export function planningToIndicatorRows(plan: PlanRow[], tours: TourRow[], trips: TripRow[], clients: ClientRow[], clocks: ClockRow[] = []): IndicatorRow[] {
  const tourById = new Map(tours.map((t) => [t.id, t]));
  const driven = drivenKmByDay(clocks);
  // Km des tournées par conducteur et jour, pour en déduire les km à vide.
  const loadedByDay = new Map<string, { km: number; complete: boolean; first: number }>();
  plan.forEach((p, i) => {
    if (p.status === 'cancelled' || !p.driver_id) return;
    const k = `${p.driver_id}|${p.planning_date}`;
    const t = p.saved_tour_id ? tourById.get(p.saved_tour_id) : undefined;
    const km = t ? n(t.distance_km) : null;
    const cur = loadedByDay.get(k) ?? { km: 0, complete: true, first: i };
    if (km == null) cur.complete = false; else cur.km += km;
    loadedByDay.set(k, cur);
  });
  const emptyAt = new Map<number, number>();
  for (const [k, v] of loadedByDay) {
    const d = driven.get(k);
    if (d != null && v.complete && v.km > 0) emptyAt.set(v.first, Math.max(0, Math.round(d - v.km)));
  }
  const clientName = new Map(clients.map((c) => [c.id, c.company || c.name || '']));
  const rows: IndicatorRow[] = [];
  plan.forEach((p, i) => {
    if (p.status === 'cancelled') return;
    const t = p.saved_tour_id ? tourById.get(p.saved_tour_id) : undefined;
    const price = t ? n(t.fixed_price) || n(t.revenue) || 0 : 0;
    const cost = t ? n(t.total_cost) : null;
    rows.push({
      date: p.planning_date,
      client: clientName.get(p.client_id || t?.client_id || '') || '',
      revenue: price,
      cost: cost != null && cost > 0 ? cost : null,
      km: t ? n(t.distance_km) : null,
      emptyKm: emptyAt.get(i) ?? null,
      onTime: tourOnTime(p),
    });
  });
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
      const planQ = (cols: string) => from<PlanRow[]>('planning_entries').select(cols)
        .eq('license_id', lid).neq('status', 'cancelled').gte('planning_date', start).lte('planning_date', end);
      const [planFull, trips, clients, clocks] = await Promise.all([
        planQ('planning_date, client_id, saved_tour_id, status, driver_id, end_time, completed_at'),
        from<TripRow[]>('trips').select('trip_date, client_id, distance_km, revenue, total_cost, status')
          .eq('license_id', lid).gte('trip_date', start).lte('trip_date', end),
        from<ClientRow[]>('clients').select('id, name, company').eq('license_id', lid),
        from<ClockRow[]>('driver_time_entries').select('driver_id, work_date, kind, odometer')
          .eq('license_id', lid).gte('work_date', start).lte('work_date', end),
      ]);
      // Avant la mise à jour de la base (colonne completed_at absente) : sans ponctualité.
      const plan = planFull.error ? await planQ('planning_date, client_id, saved_tour_id, status, driver_id, end_time') : planFull;
      const planRows = plan.data ?? [];
      const ids = [...new Set(planRows.map((p) => p.saved_tour_id).filter(Boolean))] as string[];
      const tours = ids.length
        ? ((await from<TourRow[]>('saved_tours').select('id, client_id, distance_km, fixed_price, revenue, total_cost').in('id', ids)).data ?? [])
        : [];
      return planningToIndicatorRows(planRows, tours, trips.data ?? [], clients.data ?? [], clocks.data ?? []);
    },
  });
}
