/**
 * Itinéraire prédéfini envoyé au conducteur (nov. 2026) — fichier identique dans OptiFret et OptiFlow.
 *
 * L'exploitation calcule un trajet poids lourd (gabarit du camion, ponts bas et routes interdites
 * évités par HERE), peut imposer des points de passage, éviter péages ou autoroutes et ajouter une
 * consigne, puis l'envoie : l'appli conducteur affiche ce tracé et guide le conducteur dessus.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { Loader2, MapPin, Plus, Route as RouteIcon, Send, Trash2, X } from 'lucide-react';
import {
  formatDuration,
  simplifyRoute,
  type DriverRoute,
  type GpsStep,
  type GpsStop,
  type LatLng,
  type TruckSpecs,
} from '@/lib/truckGps';
import { t, dateLocale } from '@/lib/i18n';

const SEMI: TruckSpecs = { weight: 44000, height: 4, length: 16.5, width: 2.55, axles: 5 };

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  /** Chargement, étapes, livraison — dans l'ordre. */
  stops: GpsStop[];
  truck?: Partial<TruckSpecs> | null;
  driverName?: string | null;
  /** Itinéraire déjà envoyé (affiché, remplaçable ou retirable). */
  current?: DriverRoute | null;
  /** Enregistre l'itinéraire (null = retirer). Renvoie false en cas d'échec. */
  onSave: (route: DriverRoute | null) => Promise<boolean>;
}

async function geocode(address: string): Promise<LatLng | null> {
  const { data, error } = await supabase.functions.invoke('here-geocode', { body: { query: address } });
  if (error) return null;
  const pos = (data as { items?: { position?: { lat: number; lng: number } }[] })?.items?.[0]?.position;
  return pos ? [pos.lat, pos.lng] : null;
}

export function SendRouteDialog({ open, onOpenChange, title, stops, truck, driverName, current, onSave }: Props) {
  const initialTruck = useMemo<TruckSpecs>(
    () => ({ ...SEMI, ...Object.fromEntries(Object.entries(truck ?? {}).filter(([, v]) => typeof v === 'number' && v > 0)) }),
    [truck],
  );
  const [specs, setSpecs] = useState<TruckSpecs>(initialTruck);
  const [via, setVia] = useState<string[]>([]);
  const [avoidTolls, setAvoidTolls] = useState(false);
  const [avoidHighways, setAvoidHighways] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<'calc' | 'send' | null>(null);
  const [preview, setPreview] = useState<DriverRoute | null>(null);
  const mapEl = useRef<HTMLDivElement | null>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);

  // Ouverture : reprend l'itinéraire déjà envoyé s'il existe.
  useEffect(() => {
    if (!open) return;
    setSpecs(current?.truck ?? initialTruck);
    setVia(current?.stops.filter((s) => s.imposed).map((s) => s.label.replace(/^Passage : /, '')) ?? []);
    setAvoidTolls(!!current?.avoid?.tolls);
    setAvoidHighways(!!current?.avoid?.highways);
    setNote(current?.note ?? '');
    setPreview(current ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Carte d'aperçu.
  useEffect(() => {
    if (!open) return;
    const tt = setTimeout(() => {
      if (!mapEl.current || map.current) return;
      const m = L.map(mapEl.current, { zoomControl: true, attributionControl: true }).setView([46.6, 2.4], 5);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">{t("OpenStreetMap")}</a>',
        maxZoom: 19,
      }).addTo(m);
      layer.current = L.layerGroup().addTo(m);
      map.current = m;
    }, 150);
    return () => {
      clearTimeout(tt);
      map.current?.remove();
      map.current = null;
      layer.current = null;
    };
  }, [open]);

  useEffect(() => {
    const m = map.current;
    const g = layer.current;
    if (!m || !g) return;
    g.clearLayers();
    if (!preview?.line.length) return;
    const pl = L.polyline(preview.line, { color: '#2563eb', weight: 5 }).addTo(g);
    preview.stops.forEach((s, i) =>
      L.circleMarker(s.pos, {
        radius: 7,
        color: '#fff',
        weight: 2,
        fillColor: s.imposed ? '#7c3aed' : i === preview.stops.length - 1 ? '#dc2626' : '#f59e0b',
        fillOpacity: 1,
      }).bindTooltip(s.label).addTo(g),
    );
    setTimeout(() => { m.invalidateSize(); m.fitBounds(pl.getBounds(), { padding: [20, 20] }); }, 50);
  }, [preview]);

  const calculate = async () => {
    setBusy('calc');
    try {
      const real = stops.filter((s) => s.address?.trim() || (s.lat != null && s.lon != null));
      if (real.length < 2 && !(real.length === 1 && via.some((v) => v.trim()))) throw new Error('Il faut au moins un départ et une arrivée.');
      const pts: { label: string; pos: LatLng; imposed?: boolean }[] = [];
      for (const s of real) {
        const pos = s.lat != null && s.lon != null ? ([s.lat, s.lon] as LatLng) : await geocode(s.address);
        if (!pos) throw new Error(`Adresse introuvable : ${s.address}`);
        pts.push({ label: s.label, pos });
      }
      // Points de passage imposés : après le chargement, dans l'ordre saisi.
      const imposed: { label: string; pos: LatLng; imposed: true }[] = [];
      for (const v of via.map((x) => x.trim()).filter(Boolean)) {
        const pos = await geocode(v);
        if (!pos) throw new Error(`Point de passage introuvable : ${v}`);
        imposed.push({ label: `Passage : ${v}`, pos, imposed: true });
      }
      const ordered = [pts[0], ...imposed, ...pts.slice(1)];
      const { data, error } = await supabase.functions.invoke('here-route', {
        body: {
          waypoints: ordered.map((p) => ({ lat: p.pos[0], lon: p.pos[1] })),
          transportMode: 'truck',
          withInstructions: true,
          avoidTolls,
          avoidHighways,
          vehicleWeight: specs.weight,
          vehicleHeight: specs.height,
          vehicleLength: specs.length,
          vehicleWidth: specs.width,
          vehicleAxles: specs.axles,
          vehicleAxleWeight: Math.min(11500, Math.round(specs.weight / specs.axles) + 1500),
        },
      });
      const d = data as { coordinates?: LatLng[]; steps?: GpsStep[]; distanceKm?: number; durationHours?: number; tollCost?: number; error?: string } | null;
      if (error || !d || d.error || !d.coordinates?.length) throw new Error('Aucun trajet poids lourd trouvé pour ces adresses et ce gabarit.');
      const slim = simplifyRoute(d.coordinates, d.steps ?? []);
      setPreview({
        v: 1,
        sentAt: new Date().toISOString(),
        note: note.trim() || null,
        truck: specs,
        distanceKm: d.distanceKm ?? 0,
        durationH: d.durationHours ?? 0,
        tollCost: d.tollCost ?? null,
        avoid: { tolls: avoidTolls, highways: avoidHighways },
        stops: ordered,
        line: slim.line,
        steps: slim.steps,
      });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Calcul impossible');
    } finally {
      setBusy(null);
    }
  };

  const send = async () => {
    if (!preview) return;
    setBusy('send');
    const ok = await onSave({ ...preview, note: note.trim() || null, sentAt: new Date().toISOString() });
    setBusy(null);
    if (ok) {
      toast.success(driverName ? t("Itinéraire envoyé à {0}", driverName) : t("Itinéraire envoyé au conducteur"));
      onOpenChange(false);
    }
  };

  const remove = async () => {
    setBusy('send');
    const ok = await onSave(null);
    setBusy(null);
    if (ok) {
      toast.success(t("Itinéraire retiré"));
      setPreview(null);
    }
  };

  const num = (k: keyof TruckSpecs, label: string, step: string) => (
    <div className="space-y-1">
      <Label className="text-xs">{label}</Label>
      <Input
        type="number"
        inputMode="decimal"
        step={step}
        min="0"
        value={k === 'weight' ? specs.weight / 1000 : specs[k]}
        onChange={(e) => {
          const v = Number(e.target.value.replace(',', '.'));
          if (v > 0) setSpecs((s) => ({ ...s, [k]: k === 'weight' ? Math.round(v * 1000) : v }));
          setPreview(null);
        }}
      />
    </div>
  );

  const changed = () => setPreview((p) => (p && p !== current ? null : p));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[92dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><RouteIcon className="h-5 w-5" /> {t("Itinéraire du conducteur")}{title ? ` — ${title}` : ''}</DialogTitle>
          <DialogDescription>
            {t("Trajet poids lourd calculé selon le gabarit du camion. Imposez des points de passage si besoin : le conducteur sera guidé sur ce tracé dans son application.")}
          </DialogDescription>
        </DialogHeader>

        {current && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-muted/40 p-2 text-sm">
            <span className="flex-1">
              {t("Itinéraire envoyé le")} {new Date(current.sentAt).toLocaleString(dateLocale(), { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
              {current.sentBy ? ` ${t("par {0}", current.sentBy)}` : ''} — {current.distanceKm.toLocaleString(dateLocale())} km
            </span>
            <Button size="sm" variant="ghost" className="gap-1 text-destructive" disabled={!!busy} onClick={() => void remove()}>
              <Trash2 className="h-3.5 w-3.5" /> {t("Retirer")}
            </Button>
          </div>
        )}

        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-3">
            <div className="space-y-1.5 text-sm">
              {stops.filter((s) => s.address?.trim()).map((s, i) => (
                <p key={i} className="flex items-start gap-2"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" /><span><span className="font-medium">{s.label}</span> — {s.address}</span></p>
              ))}
            </div>

            <div className="space-y-2">
              <Label className="text-xs">{t("Points de passage imposés (après le chargement, dans l'ordre)")}</Label>
              {via.map((v, i) => (
                <div key={i} className="flex gap-2">
                  <Input value={v} placeholder={t("Ville, adresse ou sortie (ex. A62 sortie 9, Montauban)")} onChange={(e) => { const n = [...via]; n[i] = e.target.value; setVia(n); changed(); }} />
                  <Button size="icon" variant="ghost" aria-label={t("Retirer ce point")} onClick={() => { setVia(via.filter((_, j) => j !== i)); changed(); }}><X className="h-4 w-4" /></Button>
                </div>
              ))}
              <Button size="sm" variant="outline" className="gap-1" onClick={() => setVia([...via, ''])}><Plus className="h-3.5 w-3.5" /> {t("Ajouter un point de passage")}</Button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {num('height', 'Hauteur (m)', '0.05')}
              {num('weight', 'Poids (t)', '0.5')}
              {num('width', 'Largeur (m)', '0.05')}
              {num('length', 'Longueur (m)', '0.5')}
              {num('axles', 'Essieux', '1')}
            </div>

            <div className="flex flex-wrap gap-4 text-sm">
              <label className="flex items-center gap-2"><Switch checked={avoidTolls} onCheckedChange={(v) => { setAvoidTolls(v); changed(); }} /> {t("Éviter les péages")}</label>
              <label className="flex items-center gap-2"><Switch checked={avoidHighways} onCheckedChange={(v) => { setAvoidHighways(v); changed(); }} /> {t("Éviter les autoroutes")}</label>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">{t("Consigne pour le conducteur (facultatif)")}</Label>
              <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("Ex. accès quai par la rue arrière, pas par le centre-ville")} />
            </div>
          </div>

          <div className="space-y-2">
            <div ref={mapEl} className="h-64 w-full overflow-hidden rounded-lg border md:h-80" />
            {preview && (
              <p className="text-sm">
                <strong>{preview.distanceKm.toLocaleString(dateLocale())} km</strong> · {formatDuration(preview.durationH * 3600)}
                {preview.tollCost ? t(" · péages ≈ {0} €", preview.tollCost.toLocaleString(dateLocale())) : ''} · {preview.steps.length} {t("manœuvres")}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <Button variant="outline" className="gap-2" disabled={!!busy} onClick={() => void calculate()}>
            {busy === 'calc' ? <Loader2 className="h-4 w-4 animate-spin" /> : <RouteIcon className="h-4 w-4" />} {preview ? 'Recalculer' : t("Calculer le trajet")}
          </Button>
          <Button className="gap-2" disabled={!preview || !!busy} onClick={() => void send()}>
            {busy === 'send' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} {t("Envoyer au conducteur")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
