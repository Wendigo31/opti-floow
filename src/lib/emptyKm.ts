/**
 * Km à vide : compte, par conducteur et par véhicule, les kilomètres roulés sans
 * marchandise (entre une livraison et le chargement suivant, ou au-delà des tournées
 * prévues), d'après le compteur relevé par le conducteur dans son appli.
 * Fichier IDENTIQUE dans OptiFret, OptiFlow et OptiXpress (src/lib/emptyKm.ts).
 */
export interface EmptyKmEntry {
  /** Jour (AAAA-MM-JJ). */
  date: string;
  /** Conducteur (nom affiché), « — » si inconnu. */
  driver: string;
  /** Véhicule (immatriculation), « — » si inconnu. */
  vehicle: string;
  /** Km roulés en charge (ou de tournée), si mesurés. */
  loadedKm: number | null;
  /** Km roulés à vide, si mesurés. */
  emptyKm: number | null;
}

export interface EmptyKmLine {
  driver: string;
  vehicle: string;
  days: number;
  loadedKm: number;
  emptyKm: number;
  /** Part des km à vide sur les km mesurés (null si rien de mesuré). */
  emptyRate: number | null;
}

const ok = (n: number | null | undefined): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0;

/** Regroupe par conducteur et véhicule (lignes triées par km à vide décroissants). */
export function summarizeEmptyKm(entries: EmptyKmEntry[]): { lines: EmptyKmLine[]; total: EmptyKmLine } {
  const map = new Map<string, EmptyKmLine & { _days: Set<string> }>();
  const total = { driver: 'Total', vehicle: '', days: 0, loadedKm: 0, emptyKm: 0, emptyRate: null as number | null, _days: new Set<string>() };
  for (const e of entries) {
    if (!ok(e.emptyKm) && !ok(e.loadedKm)) continue;
    const k = `${e.driver}|${e.vehicle}`;
    const cur = map.get(k) ?? { driver: e.driver || '—', vehicle: e.vehicle || '—', days: 0, loadedKm: 0, emptyKm: 0, emptyRate: null, _days: new Set<string>() };
    for (const t of [cur, total]) {
      if (ok(e.loadedKm)) t.loadedKm += e.loadedKm;
      if (ok(e.emptyKm)) t.emptyKm += e.emptyKm;
      t._days.add(`${k}|${e.date}`);
    }
    map.set(k, cur);
  }
  const finish = (l: EmptyKmLine & { _days: Set<string> }): EmptyKmLine => {
    const sum = l.loadedKm + l.emptyKm;
    return { driver: l.driver, vehicle: l.vehicle, days: l._days.size, loadedKm: Math.round(l.loadedKm), emptyKm: Math.round(l.emptyKm), emptyRate: sum > 0 ? l.emptyKm / sum : null };
  };
  const lines = [...map.values()].map(finish).sort((a, b) => b.emptyKm - a.emptyKm || a.driver.localeCompare(b.driver));
  return { lines, total: finish(total) };
}

/** Export CSV (séparateur « ; », lisible directement par Excel en français). */
export function emptyKmCsv(entries: EmptyKmEntry[], period: string): string {
  const { lines, total } = summarizeEmptyKm(entries);
  const pct = (r: number | null) => (r == null ? '' : `${(r * 100).toFixed(1).replace('.', ',')} %`);
  const cell = (v: string | number) => {
    let s = String(v);
    // Texte commençant par = + - @ : Excel le prendrait pour une formule → apostrophe devant.
    if (typeof v !== 'number' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const rows: (string | number)[][] = [
    [`Km à vide — ${period}`],
    ['Conducteur', 'Véhicule', 'Jours mesurés', 'Km en charge', 'Km à vide', 'Part à vide'],
    ...lines.map((l) => [l.driver, l.vehicle, l.days, l.loadedKm, l.emptyKm, pct(l.emptyRate)]),
    ['Total', '', total.days, total.loadedKm, total.emptyKm, pct(total.emptyRate)],
    [],
    ['Détail par jour'],
    ['Date', 'Conducteur', 'Véhicule', 'Km en charge', 'Km à vide'],
    ...entries
      .filter((e) => ok(e.emptyKm) || ok(e.loadedKm))
      .slice()
      .sort((a, b) => a.date.localeCompare(b.date) || a.driver.localeCompare(b.driver))
      .map((e) => [e.date.split('-').reverse().join('/'), e.driver, e.vehicle, ok(e.loadedKm) ? Math.round(e.loadedKm) : '', ok(e.emptyKm) ? Math.round(e.emptyKm) : '']),
  ];
  return '﻿' + rows.map((r) => r.map(cell).join(';')).join('\r\n');
}

/**
 * Affrètements successifs d'un même véhicule : km à vide = compteur au chargement
 * moins compteur à la livraison précédente ; km en charge = livraison − chargement.
 * Écart négatif ou > 1 500 km (erreur de saisie, véhicule changé) : non compté.
 */
export interface OdometerLeg { id: string; vehicle: string; driver: string; date: string; at: string; start: number | null; end: number | null }
export function legsToEmptyKm(legs: OdometerLeg[]): Map<string, EmptyKmEntry> {
  const out = new Map<string, EmptyKmEntry>();
  const byVehicle = new Map<string, OdometerLeg[]>();
  for (const l of legs) {
    if (!l.vehicle || l.vehicle === '—') continue;
    byVehicle.set(l.vehicle, [...(byVehicle.get(l.vehicle) ?? []), l]);
  }
  const plausible = (d: number) => d >= 0 && d <= 1500;
  for (const list of byVehicle.values()) {
    list.sort((a, b) => a.at.localeCompare(b.at));
    list.forEach((l, i) => {
      const prev = i > 0 ? list[i - 1] : null;
      const loaded = l.start != null && l.end != null && plausible(l.end - l.start) ? l.end - l.start : null;
      const empty = prev?.end != null && l.start != null && plausible(l.start - prev.end) ? l.start - prev.end : null;
      out.set(l.id, { date: l.date, driver: l.driver, vehicle: l.vehicle, loadedKm: loaded, emptyKm: empty });
    });
  }
  return out;
}
