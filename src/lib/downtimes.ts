/**
 * Immobilisations de véhicules et remorques (table vehicle_downtimes).
 * Fichier commun à OptiFret, OptiFlow et OptiXpress.
 */
export type DowntimeReason =
  | 'entretien' | 'panne' | 'accident' | 'concession' | 'controle_technique'
  | 'pneumatiques' | 'carrosserie' | 'expertise' | 'administratif' | 'autre';

export interface VehicleDowntime {
  id: string;
  license_id: string;
  asset_type: 'vehicle' | 'trailer';
  asset_id: string;
  asset_label: string | null;
  reason: DowntimeReason;
  info: string | null;
  start_date: string;
  /** Vide : immobilisé jusqu'à nouvel ordre. */
  end_date: string | null;
  declared_by: string | null;
  created_at: string;
}

export const DOWNTIME_REASONS: { value: DowntimeReason; label: string }[] = [
  { value: 'entretien', label: 'Entretien / révision' },
  { value: 'panne', label: 'Panne' },
  { value: 'accident', label: 'Accident' },
  { value: 'concession', label: 'En concession / garage' },
  { value: 'controle_technique', label: 'Contrôle technique / mines' },
  { value: 'pneumatiques', label: 'Pneumatiques' },
  { value: 'carrosserie', label: 'Carrosserie' },
  { value: 'expertise', label: 'Sinistre / expertise' },
  { value: 'administratif', label: 'Administratif (papiers, assurance)' },
  { value: 'autre', label: 'Autre' },
];

export const reasonLabel = (r: string) => DOWNTIME_REASONS.find((x) => x.value === r)?.label ?? r;

/** Date du jour à Paris, AAAA-MM-JJ. */
export const todayIso = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });

/** Vrai si l'immobilisation couvre au moins un jour de la période [from, to] (dates AAAA-MM-JJ). */
export function overlaps(d: Pick<VehicleDowntime, 'start_date' | 'end_date'>, from: string, to: string = from): boolean {
  return d.start_date <= to && (!d.end_date || d.end_date >= from);
}

/** Immobilisations d'un véhicule ou d'une remorque sur une période. */
export function downtimesFor(list: VehicleDowntime[], assetId: string | null | undefined, from: string, to: string = from) {
  if (!assetId) return [];
  return list.filter((d) => d.asset_id === assetId && overlaps(d, from, to));
}

export type DowntimeStatus = 'en_cours' | 'a_venir' | 'terminee';
export function downtimeStatus(d: Pick<VehicleDowntime, 'start_date' | 'end_date'>, today = todayIso()): DowntimeStatus {
  if (d.start_date > today) return 'a_venir';
  if (d.end_date && d.end_date < today) return 'terminee';
  return 'en_cours';
}

export const frDate = (d: string | null | undefined) =>
  d ? new Date(`${d.slice(0, 10)}T00:00:00`).toLocaleDateString('fr-FR') : '';

/** « depuis le 02/12 » / « du 02/12 au 05/12 » / « jusqu'à nouvel ordre ». */
export function periodText(d: Pick<VehicleDowntime, 'start_date' | 'end_date'>): string {
  return d.end_date ? `du ${frDate(d.start_date)} au ${frDate(d.end_date)}` : `depuis le ${frDate(d.start_date)}, jusqu'à nouvel ordre`;
}
