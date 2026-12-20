import { t, dateLocale } from '@/lib/i18n';
/**
 * Indices CNR gazole professionnels publiés (indexation gazole des factures).
 * Fichier IDENTIQUE dans OptiFret, OptiFlow et OptiXpress (src/lib/cnrIndices.ts).
 *
 * Les valeurs viennent d'un fichier public tenu à jour chaque mois après la publication
 * du CNR (avant-dernier jour du mois). L'appli propose le dernier indice ; la société
 * choisit de l'appliquer tout seul chaque mois ou à la main.
 */
export type CnrSeries = 'trm' | 'trm75';

export const CNR_SERIES_LABELS: Record<CnrSeries, string> = {
  trm: t("Poids lourds (7,5 t et plus)"),
  trm75: t("Moins de 7,5 tonnes"),
};

export const CNR_DATA_URL = 'https://raw.githubusercontent.com/Wendigo31/opti-floow/main/public-data/cnr-gazole.json';

export interface CnrData {
  source: string;
  updated: string;
  series: Partial<Record<CnrSeries, { label: string; values: Record<string, number> }>>;
}

export interface CnrLatest { series: CnrSeries; month: string; value: number; label: string; source: string }

/** « 2026-10 » → « octobre 2026 ». */
export function cnrMonthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number);
  if (!y || !m) return month;
  return new Date(y, m - 1, 1).toLocaleDateString(dateLocale(), { month: 'long', year: 'numeric' });
}

export function latestCnr(data: CnrData | null | undefined, series: CnrSeries): CnrLatest | null {
  const values = data?.series?.[series]?.values;
  if (!values) return null;
  const months = Object.keys(values).filter((k) => /^\d{4}-\d{2}$/.test(k) && Number.isFinite(values[k])).sort();
  const month = months[months.length - 1];
  if (!month) return null;
  return { series, month, value: values[month], label: cnrMonthLabel(month), source: data?.source || 'https://www.cnr.fr' };
}

const CACHE_KEY = 'opti-cnr-gazole';
const CACHE_MS = 6 * 60 * 60 * 1000;

/** Lit le fichier des indices (cache de 6 h sur l'appareil) ; null si injoignable. */
export async function fetchCnrIndices(fetcher: typeof fetch = fetch): Promise<CnrData | null> {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (raw) {
      const c = JSON.parse(raw) as { at: number; data: CnrData };
      if (Date.now() - c.at < CACHE_MS) return c.data;
    }
  } catch { /* stockage indisponible */ }
  try {
    const res = await fetcher(CNR_DATA_URL, { cache: 'no-store' });
    if (!res.ok) return null;
    const data = (await res.json()) as CnrData;
    try { localStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), data })); } catch { /* stockage indisponible */ }
    return data;
  } catch {
    return null;
  }
}
