/**
 * Lecture des téléchargements de l'unité embarquée du chronotachygraphe (fichier « véhicule »,
 * .ddd / .V1B / .esm), règlement UE 2016/799, annexe IC, appendice 7. Fichier identique dans
 * OptiFret et OptiFlow.
 *
 * Le fichier est une suite de transferts : 0x76, TREP (genre de données), puis les données.
 *  - 1re génération : TREP 0x01 aperçu, 0x02 activités d'une journée, 0x03 événements,
 *    0x04 vitesse détaillée, 0x05 données techniques (structures de taille fixe).
 *  - 2e génération (tachygraphe intelligent) : TREP 0x21…0x25 (v1) et 0x31…0x35 (v2), données
 *    en tableaux d'enregistrements (type 1 octet, taille 2, nombre 2) ; le bloc finit par la signature.
 * On en tire, par journée : kilométrage, conducteurs (cartes insérées), activités des deux
 * lecteurs et la conduite sans carte (infraction : article R. 3315-4 du Code des transports).
 */
import type { Activity, ActivityChange } from './tachograph';

export interface VuCardSession {
  cardNumber: string;
  surname: string | null;
  firstNames: string | null;
  /** 0 = lecteur conducteur, 1 = lecteur second conducteur. */
  slot: 0 | 1;
  insertedAt: string | null;
  withdrawnAt: string | null;
  odometerIn: number | null;
  odometerOut: number | null;
}

export interface VuDay {
  date: string;
  odometerMidnight: number | null;
  distanceKm: number;
  sessions: VuCardSession[];
  /** Activités du lecteur conducteur (0) et second conducteur (1). */
  slots: [ActivityChange[], ActivityChange[]];
  /** Minutes de conduite enregistrées sans carte dans le lecteur conducteur. */
  drivingWithoutCardMin: number;
}

export interface VuDownload {
  generation: 1 | 2;
  vin: string | null;
  registration: string | null;
  days: VuDay[];
}

const ACT: Activity[] = ['rest', 'availability', 'work', 'driving'];
const GEN1 = new Set([0x01, 0x02, 0x03, 0x04, 0x05]);
const GEN2 = new Set([0x21, 0x22, 0x23, 0x24, 0x25, 0x31, 0x32, 0x33, 0x34, 0x35]);

/** Vrai si le fichier commence comme un téléchargement d'unité embarquée (0x76 + TREP). */
export function isVehicleUnitFile(buffer: ArrayBuffer): boolean {
  const b = new Uint8Array(buffer);
  return b.length > 2 && b[0] === 0x76 && (GEN1.has(b[1]) || GEN2.has(b[1]));
}

class Reader {
  constructor(public b: Uint8Array, public i = 0) {}
  get left() { return this.b.length - this.i; }
  u8() { return this.b[this.i++]; }
  u16() { const v = (this.b[this.i] << 8) | this.b[this.i + 1]; this.i += 2; return v; }
  u24() { const v = (this.b[this.i] << 16) | (this.b[this.i + 1] << 8) | this.b[this.i + 2]; this.i += 3; return v; }
  u32() { const v = ((this.b[this.i] << 24) >>> 0) + (this.b[this.i + 1] << 16) + (this.b[this.i + 2] << 8) + this.b[this.i + 3]; this.i += 4; return v; }
  bytes(n: number) { const v = this.b.subarray(this.i, this.i + n); this.i += n; return v; }
  skip(n: number) { this.i += n; }
}

const text = (bytes: Uint8Array) => {
  let s = '';
  for (const c of bytes) s += c >= 0x20 && c !== 0xff ? String.fromCharCode(c) : ' ';
  return s.replace(/\s+/g, ' ').trim();
};
/** Texte précédé de sa page de codes (1 octet). */
const named = (bytes: Uint8Array) => text(bytes.subarray(1)) || null;
const iso = (sec: number) => (sec > 0 && sec < 0xffffffff ? new Date(sec * 1000).toISOString() : null);
const odo = (v: number) => (v > 0 && v < 0xffffff ? v : null);

function readActivity(v: number): { slot: 0 | 1; change: ActivityChange } {
  return {
    slot: ((v >> 15) & 1) as 0 | 1,
    change: { crew: ((v >> 14) & 1) === 1, cardOut: ((v >> 13) & 1) === 1, activity: ACT[(v >> 11) & 3], minute: v & 0x7ff },
  };
}

/** VuCardIWRecord : 129 octets (1re génération) ou 132 (2e). */
function readSession(r: Reader, gen: 1 | 2): VuCardSession {
  const surname = named(r.bytes(36));
  const firstNames = named(r.bytes(36));
  r.skip(2); // type de carte + pays
  const cardNumber = text(r.bytes(16));
  if (gen === 2) r.skip(1); // génération de la carte
  r.skip(4); // date d'expiration
  const insertedAt = iso(r.u32());
  const odometerIn = odo(r.u24());
  const slot = (r.u8() === 1 ? 1 : 0) as 0 | 1;
  const withdrawnAt = iso(r.u32());
  const odometerOut = odo(r.u24());
  r.skip(gen === 2 ? 20 : 19); // véhicule précédent
  r.skip(1); // saisie manuelle
  return { cardNumber, surname, firstNames, slot, insertedAt, withdrawnAt, odometerIn, odometerOut };
}

/** Conduite dans le lecteur conducteur alors qu'aucune carte n'y est insérée. */
export function drivingWithoutCard(changes: ActivityChange[]): number {
  const s = [...changes].sort((a, b) => a.minute - b.minute);
  let total = 0;
  s.forEach((c, i) => {
    const end = Math.min(i + 1 < s.length ? s[i + 1].minute : 1440, 1440);
    if (c.activity === 'driving' && c.cardOut) total += Math.max(0, end - Math.min(c.minute, 1440));
  });
  return total;
}

function makeDay(date: number, odometerMidnight: number | null, sessions: VuCardSession[], acts: number[]): VuDay {
  const slots: [ActivityChange[], ActivityChange[]] = [[], []];
  for (const v of acts) { const a = readActivity(v); slots[a.slot].push(a.change); }
  slots.forEach((l) => l.sort((a, b) => a.minute - b.minute));
  return {
    date: new Date(date * 1000).toISOString().slice(0, 10),
    odometerMidnight,
    distanceKm: 0,
    sessions,
    slots,
    drivingWithoutCardMin: drivingWithoutCard(slots[0]),
  };
}

/** 1re génération : longueur du bloc et lecture de l'aperçu / des activités. */
function gen1Block(r: Reader, trep: number, out: VuDownload): boolean {
  if (trep === 0x01) {
    r.skip(194 + 194);
    out.vin = text(r.bytes(17)) || null;
    r.skip(1);
    out.registration = named(r.bytes(14));
    r.skip(4 + 8 + 1 + 58);
    const locks = r.u8(); r.skip(locks * 98);
    const controls = r.u8(); r.skip(controls * 31);
    r.skip(128);
    return true;
  }
  if (trep === 0x02) {
    const date = r.u32();
    const midnight = odo(r.u24());
    const nIw = r.u16();
    if (nIw * 129 > r.left) return false;
    const sessions = Array.from({ length: nIw }, () => readSession(r, 1));
    const nAct = r.u16();
    if (nAct * 2 > r.left) return false;
    const acts = Array.from({ length: nAct }, () => r.u16());
    const places = r.u8(); r.skip(places * 28);
    const conds = r.u16(); r.skip(conds * 5);
    r.skip(128);
    out.days.push(makeDay(date, midnight, sessions, acts));
    return true;
  }
  if (trep === 0x03) {
    const f = r.u8(); r.skip(f * 82);
    const e = r.u8(); r.skip(e * 83);
    r.skip(9);
    const o = r.u8(); r.skip(o * 31);
    const t = r.u8(); r.skip(t * 98);
    r.skip(128);
    return true;
  }
  if (trep === 0x04) { const n = r.u16(); r.skip(n * 64 + 128); return true; }
  if (trep === 0x05) { r.skip(116 + 20); const n = r.u8(); r.skip(n * 167 + 128); return true; }
  return false;
}

/** 2e génération : tableaux d'enregistrements jusqu'à la signature (type 0x08). */
function gen2Block(r: Reader, trep: number, out: VuDownload): boolean {
  let date = 0;
  let midnight: number | null = null;
  const sessions: VuCardSession[] = [];
  const acts: number[] = [];
  for (let guard = 0; guard < 64 && r.left >= 5; guard++) {
    const type = r.u8();
    const size = r.u16();
    const count = r.u16();
    if (size * count > r.left) return false;
    const end = r.i + size * count;
    if (type === 0x06 && size === 4 && count) date = new Reader(r.b, r.i).u32();
    else if (type === 0x05 && size === 3 && count) midnight = odo(new Reader(r.b, r.i).u24());
    else if (type === 0x0d && size >= 132) for (let k = 0; k < count; k++) sessions.push(readSession(new Reader(r.b, r.i + k * size), 2));
    else if (type === 0x01 && size === 2) for (let k = 0; k < count; k++) acts.push((r.b[r.i + k * 2] << 8) | r.b[r.i + k * 2 + 1]);
    else if (type === 0x0a && size === 17 && count) out.vin = text(r.bytes(17)) || null;
    else if (type === 0x24 && size >= 15 && count) out.registration = named(r.b.subarray(r.i + 1, r.i + 15));
    else if (type === 0x0b && size >= 14 && count && !out.registration) out.registration = named(r.b.subarray(r.i, r.i + 14));
    r.i = end;
    if (type === 0x08) break; // signature : fin du bloc
  }
  if ((trep & 0x0f) === 0x02 && date) out.days.push(makeDay(date, midnight, sessions, acts));
  return true;
}

/** Lit un téléchargement d'unité embarquée. Lève une erreur si ce n'en est pas un. */
export function parseVehicleUnit(buffer: ArrayBuffer): VuDownload {
  const b = new Uint8Array(buffer);
  if (!isVehicleUnitFile(buffer)) throw new Error("Ce fichier n'est pas un téléchargement de chronotachygraphe (véhicule)");
  const out: VuDownload = { generation: GEN2.has(b[1]) ? 2 : 1, vin: null, registration: null, days: [] };
  const r = new Reader(b);
  while (r.left >= 2) {
    if (r.u8() !== 0x76) break;
    const trep = r.u8();
    const ok = GEN1.has(trep) ? gen1Block(r, trep, out) : GEN2.has(trep) ? gen2Block(r, trep, out) : false;
    if (!ok || r.left < 0) break;
  }
  // Kilométrage du jour : compteur de minuit du lendemain, sinon cartes insérées ce jour-là.
  out.days.sort((a, c) => a.date.localeCompare(c.date));
  out.days.forEach((d, i) => {
    const next = out.days[i + 1];
    const nextDay = new Date(Date.parse(`${d.date}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
    if (next && next.date === nextDay && d.odometerMidnight != null && next.odometerMidnight != null && next.odometerMidnight >= d.odometerMidnight) {
      d.distanceKm = next.odometerMidnight - d.odometerMidnight;
    } else {
      const ins = d.sessions.map((s) => s.odometerIn).filter((v): v is number => v != null);
      const outs = d.sessions.map((s) => s.odometerOut).filter((v): v is number => v != null);
      d.distanceKm = ins.length && outs.length ? Math.max(0, Math.max(...outs) - Math.min(...ins)) : 0;
    }
    if (d.distanceKm > 2000) d.distanceKm = 0; // compteur remis à zéro ou erreur de lecture
  });
  if (!out.days.length && !out.vin && !out.registration) throw new Error('Aucune donnée lisible dans ce fichier véhicule');
  return out;
}

/** Conducteurs d'une journée (lecteur conducteur), noms tels qu'inscrits sur les cartes. */
export const dayDrivers = (d: VuDay) => [...new Map(d.sessions.filter((s) => s.slot === 0).map((s) => [s.cardNumber, [s.firstNames, s.surname].filter(Boolean).join(' ') || s.cardNumber])).values()];
