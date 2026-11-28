import { describe, expect, it } from 'vitest';
import { cumulative, haversine, nextStep, remainingFrom, snapToRoute, formatDistance, type LatLng, type GpsStep } from './truckGps';

const line: LatLng[] = [
  [43.6, 1.44],
  [43.601, 1.44],
  [43.602, 1.44],
  [43.602, 1.442],
  [43.602, 1.444],
];
const steps: GpsStep[] = [
  { instruction: 'Partez vers le nord', action: 'depart', lengthM: 222, durationS: 20, index: 0 },
  { instruction: 'Tournez à droite', action: 'turn', direction: 'right', lengthM: 320, durationS: 30, index: 2 },
  { instruction: 'Vous êtes arrivé', action: 'arrive', lengthM: 0, durationS: 0, index: 4 },
];

describe('GPS poids lourd', () => {
  it('mesure les distances', () => {
    expect(Math.round(haversine([43.6, 1.44], [43.601, 1.44]))).toBe(111);
    const cum = cumulative(line);
    expect(Math.round(cum[2])).toBe(222);
  });
  it('place le camion sur le tracé et détecte la sortie de route', () => {
    const on = snapToRoute(line, [43.6005, 1.44001]);
    expect(on.index).toBe(0);
    expect(on.offRouteM).toBeLessThan(5);
    const off = snapToRoute(line, [43.6005, 1.45]);
    expect(off.offRouteM).toBeGreaterThan(500);
  });
  it('donne la prochaine manœuvre et la distance restante', () => {
    const cum = cumulative(line);
    const pos = snapToRoute(line, [43.6015, 1.44]);
    const n = nextStep(steps, cum, pos.index, pos.t);
    expect(n.step?.instruction).toBe('Tournez à droite');
    expect(Math.round(n.distanceM)).toBeGreaterThan(50);
    expect(Math.round(n.distanceM)).toBeLessThan(60);
    expect(remainingFrom(cum, pos.index, pos.t)).toBeGreaterThan(n.distanceM);
    expect(formatDistance(1234)).toBe('1,2 km');
  });
});

describe('itinéraire envoyé au conducteur', () => {
  it('allège le tracé en gardant les manœuvres', async () => {
    const { simplifyRoute } = await import('./truckGps');
    // ligne droite de 1 000 points avec un virage au point 600
    const line: [number, number][] = Array.from({ length: 1000 }, (_, i) => (i < 600 ? [43.6 + i * 0.0001, 1.44] : [43.66, 1.44 + (i - 600) * 0.0001]));
    const steps = [{ instruction: 'Tournez à droite', action: 'turn', direction: 'right', lengthM: 0, durationS: 0, index: 600 }, { instruction: 'Arrivée', action: 'arrive', lengthM: 0, durationS: 0, index: 999 }];
    const r = simplifyRoute(line, steps);
    expect(r.line.length).toBeLessThan(10);
    expect(r.line[r.steps[0].index]).toEqual([43.66, 1.44]);
    expect(r.steps[1].index).toBe(r.line.length - 1);
  });
  it('lien Google Maps qui suit le tracé', async () => {
    const { googleMapsFollowUrl } = await import('./truckGps');
    const line: [number, number][] = Array.from({ length: 100 }, (_, i) => [43 + i * 0.01, 1]);
    const url = googleMapsFollowUrl({ line });
    expect(url).toContain('destination=43.99000,1.00000');
    expect(decodeURIComponent(url.split('waypoints=')[1].split('&')[0]).split('|')).toHaveLength(8);
  });
});
