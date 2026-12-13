/**
 * Relevés tachy : archivage des fichiers .ddd d'origine (12 mois minimum, règlement UE
 * 165/2014, art. 33) et journées lues dans les fichiers véhicule (table tacho_vehicle_days).
 * Fichier identique dans OptiFret et OptiFlow.
 */
import { supabase } from '@/integrations/supabase/client';
import { asRow } from '@/lib/json';
import type { TablesInsert } from '@/integrations/supabase/types';
import type { VuDownload } from './tachoVehicle';

const BUCKET = 'tacho-files';

export interface TachoFile {
  id: string; kind: 'card' | 'vehicle'; file_name: string; path: string; size: number; label: string | null;
  period_start: string | null; period_end: string | null; keep_until: string; uploaded_at: string;
}

export interface VehicleDayRow {
  registration: string; vin: string | null; day: string; distance_km: number; odometer_km: number | null;
  sessions: VuDownload['days'][number]['sessions']; slots: VuDownload['days'][number]['slots'];
  driving_without_card_min: number; source: string | null;
}

export async function sha256Hex(bytes: ArrayBuffer): Promise<string> {
  const h = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Date jusqu'à laquelle garder le fichier : 1 an après la dernière journée qu'il contient. */
export function keepUntil(periodEnd: string | null, today = new Date()): string {
  const base = periodEnd ? new Date(`${periodEnd}T00:00:00Z`) : today;
  const d = new Date(Math.max(base.getTime(), today.getTime()));
  d.setUTCFullYear(d.getUTCFullYear() + 1);
  return d.toISOString().slice(0, 10);
}

const safe = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9._-]+/g, '_').slice(0, 80);

/** Archive le fichier d'origine (une seule fois : repéré par son empreinte). */
export async function archiveTachoFile(licenseId: string, file: File, kind: 'card' | 'vehicle', meta: { label: string | null; periodStart: string | null; periodEnd: string | null }): Promise<'archived' | 'already'> {
  const bytes = await file.arrayBuffer();
  const sha = await sha256Hex(bytes);
  const { data: existing } = await supabase.from('tacho_files').select('id').eq('license_id', licenseId).eq('sha256', sha).maybeSingle();
  if (existing) return 'already';
  const now = new Date();
  const path = `${licenseId}/${now.toISOString().slice(0, 7)}/${sha.slice(0, 16)}-${safe(file.name)}`;
  const up = await supabase.storage.from(BUCKET).upload(path, new Blob([bytes], { type: 'application/octet-stream' }), { upsert: false });
  if (up.error && !/exists/i.test(up.error.message)) throw new Error(up.error.message);
  const { error } = await supabase.from('tacho_files').insert({
    license_id: licenseId, kind, file_name: file.name.slice(0, 200), path, size: bytes.byteLength, sha256: sha,
    label: meta.label, period_start: meta.periodStart, period_end: meta.periodEnd, keep_until: keepUntil(meta.periodEnd, now),
  });
  if (error && !/duplicate/i.test(error.message)) throw new Error(error.message);
  return 'archived';
}

export async function listTachoFiles(licenseId: string): Promise<TachoFile[]> {
  const { data, error } = await supabase.from('tacho_files').select('id, kind, file_name, path, size, label, period_start, period_end, keep_until, uploaded_at').eq('license_id', licenseId).order('uploaded_at', { ascending: false }).limit(500);
  if (error) throw new Error(error.message);
  return asRow<TachoFile[]>(data ?? []);
}

export async function tachoFileUrl(path: string): Promise<string> {
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 300);
  if (error || !data) throw new Error(error?.message || 'Lien indisponible');
  return data.signedUrl;
}

/** Enregistre (ou remplace) les journées d'un fichier véhicule. */
export async function saveVehicleDays(licenseId: string, vu: VuDownload, source: string): Promise<number> {
  const registration = (vu.registration || vu.vin || 'VEHICULE-INCONNU').toUpperCase();
  const rows = vu.days.map((d) => ({
    license_id: licenseId, registration, vin: vu.vin, day: d.date, distance_km: Math.round(d.distanceKm || 0),
    odometer_km: d.odometerMidnight, sessions: d.sessions, slots: d.slots, driving_without_card_min: d.drivingWithoutCardMin, source,
  }));
  for (let i = 0; i < rows.length; i += 200) {
    const { error } = await supabase.from('tacho_vehicle_days').upsert(asRow<TablesInsert<'tacho_vehicle_days'>[]>(rows.slice(i, i + 200)), { onConflict: 'license_id,registration,day' });
    if (error) throw new Error(error.message);
  }
  return rows.length;
}

export async function loadVehicleMonth(licenseId: string, month: string): Promise<VehicleDayRow[]> {
  const first = `${month}-01`;
  const next = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 1)).toISOString().slice(0, 10);
  const { data, error } = await supabase.from('tacho_vehicle_days').select('registration, vin, day, distance_km, odometer_km, sessions, slots, driving_without_card_min, source')
    .eq('license_id', licenseId).gte('day', first).lt('day', next).order('registration').order('day').limit(5000);
  if (error) throw new Error(error.message);
  return asRow<VehicleDayRow[]>(data ?? []);
}
