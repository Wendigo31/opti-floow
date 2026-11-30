import { describe, expect, it } from 'vitest';
import { drivingWithoutCard, isVehicleUnitFile, parseVehicleUnit } from './tachoVehicle';

// Construction d'un téléchargement 1re génération minimal : aperçu + deux journées.
const u16 = (v: number) => [(v >> 8) & 0xff, v & 0xff];
const u24 = (v: number) => [(v >> 16) & 0xff, (v >> 8) & 0xff, v & 0xff];
const u32 = (v: number) => [(v >>> 24) & 0xff, (v >> 16) & 0xff, (v >> 8) & 0xff, v & 0xff];
const str = (s: string, n: number) => Array.from({ length: n }, (_, i) => (i < s.length ? s.charCodeAt(i) : 0x20));
const zeros = (n: number) => Array(n).fill(0);
const sec = (iso: string) => Date.parse(iso) / 1000;
const act = (slot: number, cardOut: boolean, a: number, minute: number) => u16((slot << 15) | ((cardOut ? 1 : 0) << 13) | (a << 11) | minute);

function overview() {
  return [0x76, 0x01, ...zeros(388), ...str('VF1ABCDEFGH123456', 17), 0x11, 0x01, ...str('AB-123-CD', 13), ...zeros(4 + 8 + 1 + 58), 0, 0, ...zeros(128)];
}
function session(surname: string, first: string, card: string, inAt: string, odoIn: number, outAt: string, odoOut: number) {
  return [0x01, ...str(surname, 35), 0x01, ...str(first, 35), 0x01, 0x11, ...str(card, 16), ...zeros(4), ...u32(sec(inAt)), ...u24(odoIn), 0, ...u32(sec(outAt)), ...u24(odoOut), ...zeros(19), 0];
}
function day(date: string, midnight: number, sessions: number[][], acts: number[][]) {
  return [0x76, 0x02, ...u32(sec(`${date}T00:00:00Z`)), ...u24(midnight), ...u16(sessions.length), ...sessions.flat(), ...u16(acts.length), ...acts.flat(), 0, 0, 0, ...zeros(128)];
}

describe('fichier véhicule du chronotachygraphe', () => {
  const file = new Uint8Array([
    ...overview(),
    ...day('2026-11-02', 245000, [session('DUPUY', 'MARC', 'F1000000123456 7', '2026-11-02T05:00:00Z', 245000, '2026-11-02T16:00:00Z', 245410)], [
      act(0, true, 0, 0), act(0, false, 3, 300), act(0, false, 0, 570), act(0, false, 3, 615), act(0, false, 0, 960), act(0, true, 3, 1000), act(0, true, 0, 1030),
    ]),
    ...day('2026-11-03', 245440, [], [act(0, true, 0, 0)]),
  ]).buffer;

  it('reconnaît un fichier véhicule', () => {
    expect(isVehicleUnitFile(file)).toBe(true);
    expect(isVehicleUnitFile(new Uint8Array([0x00, 0x02, 0x01]).buffer)).toBe(false);
  });

  it('lit le véhicule, les journées, les conducteurs et le kilométrage', () => {
    const vu = parseVehicleUnit(file);
    expect(vu.generation).toBe(1);
    expect(vu.vin).toBe('VF1ABCDEFGH123456');
    expect(vu.registration).toBe('AB-123-CD');
    expect(vu.days.map((d) => d.date)).toEqual(['2026-11-02', '2026-11-03']);
    const d = vu.days[0];
    expect(d.distanceKm).toBe(440);
    expect(d.sessions[0]).toMatchObject({ surname: 'DUPUY', firstNames: 'MARC', slot: 0, odometerIn: 245000, odometerOut: 245410 });
    expect(d.slots[0]).toHaveLength(7);
    expect(d.drivingWithoutCardMin).toBe(30);
  });

  it('compte la conduite sans carte', () => {
    expect(drivingWithoutCard([
      { minute: 0, activity: 'driving', cardOut: true, crew: false },
      { minute: 20, activity: 'rest', cardOut: true, crew: false },
    ])).toBe(20);
  });

  it('refuse un fichier qui n\'est pas un fichier véhicule', () => {
    expect(() => parseVehicleUnit(new Uint8Array([1, 2, 3]).buffer)).toThrow();
  });
});
