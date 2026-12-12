// Appli conducteur OptiFlow (12/12/2026) : recalcul d'un trajet camion quand le conducteur a
// quitté l'itinéraire envoyé par l'exploitation. Accès par le jeton du lien conducteur
// (fonction _driver_link), une demande par minute au plus par conducteur.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { decodeHerePolyline } from '../_shared/herePolyline.ts';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const lastCall = new Map<string, number>();

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
  try {
    const body = await req.json().catch(() => ({}));
    const token = typeof body.token === 'string' ? body.token : '';
    if (token.length < 20 || token.length > 200) return json({ ok: false, error: 'Lien conducteur invalide' }, 401);

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: link, error: linkError } = await admin.rpc('_driver_link', { p_token: token });
    const driver = Array.isArray(link) ? link[0] : link;
    if (linkError || !driver?.license_id) return json({ ok: false, error: 'Lien conducteur invalide' }, 401);

    const key = `${driver.license_id}:${driver.driver_id}`;
    if (Date.now() - (lastCall.get(key) ?? 0) < 60_000) return json({ ok: false, error: 'Recalcul déjà demandé il y a moins d’une minute' }, 429);
    lastCall.set(key, Date.now());

    const num = (v: unknown, lo: number, hi: number) => { const n = Number(v); return Number.isFinite(n) && n >= lo && n <= hi ? n : null; };
    const pt = (p: unknown) => {
      const o = p as { lat?: unknown; lon?: unknown } | null;
      const lat = num(o?.lat, -90, 90), lon = num(o?.lon, -180, 180);
      return lat === null || lon === null ? null : { lat, lon };
    };
    const from = pt(body.from);
    const to = (Array.isArray(body.to) ? body.to : []).slice(0, 20).map(pt).filter(Boolean) as { lat: number; lon: number }[];
    if (!from || !to.length) return json({ ok: false, error: 'Position ou arrêts manquants' }, 400);

    const apiKey = Deno.env.get('HERE_API_KEY') ?? Deno.env.get('HERE_MAPS_API_KEY');
    if (!apiKey) return json({ ok: false, error: 'Calcul d’itinéraire indisponible' }, 503);
    const truck = (body.truck ?? {}) as Record<string, unknown>;
    const params = new URLSearchParams({
      transportMode: 'truck', origin: `${from.lat},${from.lon}`, destination: `${to[to.length - 1].lat},${to[to.length - 1].lon}`,
      return: 'polyline,summary,actions,instructions', lang: 'fr-FR', apiKey,
    });
    params.append('truck[grossWeight]', String(Math.round(num(truck.weight, 1000, 60000) ?? 44000)));
    params.append('truck[height]', String(Math.round((num(truck.height, 1, 5) ?? 4) * 100)));
    params.append('truck[length]', String(Math.round((num(truck.length, 3, 30) ?? 16.5) * 100)));
    params.append('truck[width]', String(Math.round((num(truck.width, 1.5, 3.5) ?? 2.55) * 100)));
    const via = to.slice(0, -1).map((w) => `via=${w.lat},${w.lon}`).join('&');
    const res = await fetch(`https://router.hereapi.com/v8/routes?${params}${via ? '&' + via : ''}`);
    if (!res.ok) return json({ ok: false, error: 'Calcul d’itinéraire impossible' }, 502);
    const data = await res.json();
    const r = data.routes?.[0];
    if (!r) return json({ ok: false, error: 'Aucun itinéraire camion trouvé' }, 404);
    const line: [number, number][] = [];
    const steps: { instruction: string; action: string; direction?: string; lengthM: number; durationS: number; index: number }[] = [];
    let durationS = 0;
    for (const sec of r.sections ?? []) {
      durationS += sec.summary?.duration ?? 0;
      const base = line.length;
      if (sec.polyline) line.push(...decodeHerePolyline(sec.polyline));
      for (const a of sec.actions ?? []) {
        steps.push({ instruction: String(a.instruction ?? ''), action: String(a.action ?? ''), direction: a.direction ? String(a.direction) : undefined, lengthM: Number(a.length ?? 0), durationS: Number(a.duration ?? 0), index: base + Number(a.offset ?? 0) });
      }
    }
    return json({ ok: true, line, steps, durationS });
  } catch {
    return json({ ok: false, error: 'Erreur serveur' }, 500);
  }
});
