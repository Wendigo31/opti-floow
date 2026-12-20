/**
 * Indicateurs clés communs à OptiFret, OptiFlow et OptiXpress.
 * Fichier IDENTIQUE dans les 3 logiciels (src/lib/keyIndicators.ts) : le modifier dans les 3.
 *
 * Chaque logiciel transforme ses prestations du mois (affrètements, tournées, trajets)
 * en lignes `IndicatorRow`. Un indicateur dont aucune ligne ne porte la donnée vaut `null`
 * et n'est pas affiché : on ne montre jamais un chiffre inventé.
 */

export interface IndicatorRow {
  /** Date de la prestation (AAAA-MM-JJ). */
  date: string;
  /** Nom du client (donneur d'ordre). */
  client: string;
  /** Chiffre d'affaires HT (€). */
  revenue: number;
  /** Coût de revient HT (€) ; null = inconnu (la ligne ne compte pas dans la marge). */
  cost: number | null;
  /** Kilomètres en charge ; null = inconnus. */
  km: number | null;
  /** Kilomètres à vide liés à la prestation ; null = non suivis. */
  emptyKm?: number | null;
  /** Remplissage du véhicule entre 0 et 1 ; null = inconnu. */
  loadRatio?: number | null;
  /** Livré à l'heure (true), en retard (false), ou non mesurable (null). */
  onTime?: boolean | null;
  /** Arrêts livrés / non livrés de la prestation (messagerie) ; absents = non suivis. */
  stopsDelivered?: number | null;
  stopsFailed?: number | null;
}

export interface ClientMargin {
  client: string;
  count: number;
  revenue: number;
  /** Marge sur les seules prestations dont le coût est connu. */
  margin: number | null;
  /** Marge / chiffre d'affaires des prestations dont le coût est connu. */
  marginRate: number | null;
}

export interface KeyIndicators {
  count: number;
  revenue: number;
  /** Marge totale sur les prestations au coût connu ; null si aucune. */
  margin: number | null;
  marginRate: number | null;
  /** Coût de revient au kilomètre (lignes avec coût et km connus). */
  costPerKm: number | null;
  /** Prix de vente au kilomètre (lignes avec km connus). */
  revenuePerKm: number | null;
  /** Part des kilomètres parcourus à vide. */
  emptyKmRate: number | null;
  /** Remplissage moyen des véhicules. */
  fillRate: number | null;
  /** Part des livraisons à l'heure. */
  punctuality: number | null;
  /** Nombre de livraisons qui ont servi au calcul de la ponctualité. */
  punctualitySample: number;
  /** Part des arrêts livrés au premier passage (livrés / livrés + non livrés). */
  deliveryRate: number | null;
  /** Nombre d'arrêts qui ont servi au calcul du taux de livraison. */
  deliverySample: number;
  /** Clients classés par chiffre d'affaires décroissant. */
  clients: ClientMargin[];
}

const num = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
};

export function computeKeyIndicators(rows: IndicatorRow[]): KeyIndicators {
  let revenue = 0;
  let costedRevenue = 0;
  let cost = 0;
  let costedCount = 0;
  let costKmCost = 0;
  let costKm = 0;
  let revKmRevenue = 0;
  let revKm = 0;
  let loadedKm = 0;
  let emptyKm = 0;
  let emptyTracked = false;
  let fillSum = 0;
  let fillCount = 0;
  let onTime = 0;
  let punctualitySample = 0;
  let stopsOk = 0;
  let stopsKo = 0;
  const byClient = new Map<string, { count: number; revenue: number; costedRevenue: number; cost: number; costed: number }>();

  for (const r of rows) {
    const rev = num(r.revenue) ?? 0;
    const c = r.cost == null ? null : num(r.cost);
    const km = r.km == null ? null : num(r.km);
    revenue += rev;
    if (c != null) {
      cost += c;
      costedRevenue += rev;
      costedCount += 1;
      if (km != null && km > 0) { costKmCost += c; costKm += km; }
    }
    if (km != null && km > 0) { revKmRevenue += rev; revKm += km; }
    const e = r.emptyKm == null ? null : num(r.emptyKm);
    if (e != null && e >= 0 && km != null && km >= 0) { emptyTracked = true; emptyKm += e; loadedKm += km; }
    const f = r.loadRatio == null ? null : num(r.loadRatio);
    if (f != null && f >= 0) { fillSum += Math.min(f, 1); fillCount += 1; }
    if (r.onTime === true || r.onTime === false) { punctualitySample += 1; if (r.onTime) onTime += 1; }
    const ok = r.stopsDelivered == null ? null : num(r.stopsDelivered);
    const ko = r.stopsFailed == null ? null : num(r.stopsFailed);
    if (ok != null && ok >= 0) stopsOk += ok;
    if (ko != null && ko >= 0) stopsKo += ko;

    const name = (r.client || '').trim() || t("Sans client");
    const cur = byClient.get(name) ?? { count: 0, revenue: 0, costedRevenue: 0, cost: 0, costed: 0 };
    cur.count += 1;
    cur.revenue += rev;
    if (c != null) { cur.cost += c; cur.costedRevenue += rev; cur.costed += 1; }
    byClient.set(name, cur);
  }

  const margin = costedCount > 0 ? costedRevenue - cost : null;
  const clients: ClientMargin[] = [...byClient.entries()]
    .map(([client, v]) => {
      const m = v.costed > 0 ? v.costedRevenue - v.cost : null;
      return {
        client,
        count: v.count,
        revenue: v.revenue,
        margin: m,
        marginRate: m != null && v.costedRevenue > 0 ? m / v.costedRevenue : null,
      };
    })
    .sort((a, b) => b.revenue - a.revenue);

  const totalKm = loadedKm + emptyKm;
  return {
    count: rows.length,
    revenue,
    margin,
    marginRate: margin != null && costedRevenue > 0 ? margin / costedRevenue : null,
    costPerKm: costKm > 0 ? costKmCost / costKm : null,
    revenuePerKm: revKm > 0 ? revKmRevenue / revKm : null,
    emptyKmRate: emptyTracked && totalKm > 0 ? emptyKm / totalKm : null,
    fillRate: fillCount > 0 ? fillSum / fillCount : null,
    punctuality: punctualitySample > 0 ? onTime / punctualitySample : null,
    punctualitySample,
    deliveryRate: stopsOk + stopsKo > 0 ? stopsOk / (stopsOk + stopsKo) : null,
    deliverySample: stopsOk + stopsKo,
    clients,
  };
}

/** Premier et dernier jour du mois de `d` (AAAA-MM-JJ, heure locale) et son libellé. */
export function monthBounds(d: Date = new Date()): { start: string; end: string; label: string } {
  const p = (n: number) => String(n).padStart(2, '0');
  const y = d.getFullYear();
  const m = d.getMonth();
  const last = new Date(y, m + 1, 0).getDate();
  const label = d.toLocaleDateString(dateLocale(), { month: 'long', year: 'numeric' });
  return { start: `${y}-${p(m + 1)}-01`, end: `${y}-${p(m + 1)}-${p(last)}`, label };
}

/** Garde les lignes dont la date tombe dans [start, end]. */
export function inPeriod<T extends { date: string }>(rows: T[], start: string, end: string): T[] {
  return rows.filter((r) => {
    const d = String(r.date || '').slice(0, 10);
    return d >= start && d <= end;
  });
}

import { t, dateLocale } from '@/lib/i18n';