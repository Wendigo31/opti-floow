/**
 * Suivi en direct : position des conducteurs pendant leur tournée du jour, envoyée chaque
 * minute par l'appli OptiGroup Conducteur (table driver_positions). Rafraîchi toutes les 30 s.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { supabase } from '@/integrations/supabase/client';
import { useLicenseContext } from '@/context/LicenseContext';
import { t } from '@/lib/i18n';

interface Pos { driver_id: string; lat: number; lng: number; speed_kmh: number | null; updated_at: string }

const ago = (iso: string) => {
  const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60_000));
  return m < 1 ? "à l'instant" : m < 60 ? `il y a ${m} min` : `il y a ${Math.floor(m / 60)} h ${m % 60} min`;
};

export function LiveDriversDialog({ open, onOpenChange, names }: { open: boolean; onOpenChange: (v: boolean) => void; names: Record<string, string> }) {
  const { licenseId } = useLicenseContext();
  const [positions, setPositions] = useState<Pos[] | null>(null);
  const [missing, setMissing] = useState(false);
  const mapEl = useRef<HTMLDivElement | null>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!open || !licenseId) return;
    let alive = true;
    const load = async () => {
      const since = new Date(Date.now() - 2 * 3600_000).toISOString();
      const { data, error } = await (supabase as unknown as {
        from: (t: string) => { select: (c: string) => { eq: (k: string, v: string) => { gte: (k: string, v: string) => Promise<{ data: Pos[] | null; error: { code?: string; message: string } | null }> } } };
      }).from('driver_positions').select('driver_id, lat, lng, speed_kmh, updated_at').eq('license_id', licenseId).gte('updated_at', since);
      if (!alive) return;
      if (error) { setMissing(true); setPositions([]); return; }
      setPositions(data ?? []);
    };
    void load();
    const t = setInterval(load, 30_000);
    return () => { alive = false; clearInterval(t); };
  }, [open, licenseId]);

  // Carte créée à l'ouverture (le conteneur n'existe qu'une fois la fenêtre affichée).
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => {
      if (!mapEl.current || map.current) return;
      const m = L.map(mapEl.current, { zoomControl: true }).setView([46.6, 2.4], 6);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© OpenStreetMap', maxZoom: 18 }).addTo(m);
      layer.current = L.layerGroup().addTo(m);
      map.current = m;
    }, 50);
    return () => {
      clearTimeout(t);
      map.current?.remove();
      map.current = null;
      layer.current = null;
    };
  }, [open]);

  const list = useMemo(() => (positions ?? []).slice().sort((a, b) => (names[a.driver_id] || '').localeCompare(names[b.driver_id] || '')), [positions, names]);

  useEffect(() => {
    const m = map.current;
    const g = layer.current;
    if (!m || !g) return;
    g.clearLayers();
    const pts: L.LatLngExpression[] = [];
    list.forEach((p) => {
      const stale = Date.now() - Date.parse(p.updated_at) > 15 * 60_000;
      const name = names[p.driver_id] || 'Conducteur';
      L.circleMarker([p.lat, p.lng], { radius: 9, color: '#fff', weight: 2, fillColor: stale ? '#9ca3af' : '#2563eb', fillOpacity: 1 })
        .bindTooltip(`${name} · ${ago(p.updated_at)}${p.speed_kmh != null ? ` · ${p.speed_kmh} km/h` : ''}`, { direction: 'top' })
        .addTo(g);
      pts.push([p.lat, p.lng]);
    });
    if (pts.length === 1) m.setView(pts[0], 11);
    else if (pts.length > 1) m.fitBounds(L.latLngBounds(pts), { padding: [40, 40] });
  }, [list, names]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl">
        <DialogTitle>{t("Suivi en direct")}</DialogTitle>
        <DialogDescription>{t("Conducteurs en tournée aujourd'hui, d'après leur appli OptiGroup Conducteur (mise à jour chaque minute).")}</DialogDescription>
        <div ref={mapEl} className="h-[55vh] min-h-[300px] w-full rounded-md border" />
        {missing ? (
          <p className="text-sm text-muted-foreground">{t("Le suivi en direct arrive avec la prochaine mise à jour de la base.")}</p>
        ) : positions && list.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("Aucun conducteur en tournée pour le moment. La position apparaît dès qu'un conducteur démarre sa tournée dans son appli.")}</p>
        ) : (
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
            {list.map((p) => <span key={p.driver_id}><b className="text-foreground">{names[p.driver_id] || t("Conducteur")}</b> · {ago(p.updated_at)}</span>)}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default LiveDriversDialog;
