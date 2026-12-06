/**
 * « Depuis un bon de commande » : on dépose le PDF (ou la photo) reçu du client, l'IA en lit
 * les champs, puis le formulaire de création s'ouvre prérempli pour vérification.
 * Fichier IDENTIQUE dans OptiFret et OptiFlow (src/components/orders/PurchaseOrderImportDialog.tsx).
 */
import { useRef, useState } from 'react';
import { FileUp, Loader2, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { supabase } from '@/integrations/supabase/client';
import { t } from '@/lib/i18n';

export interface OrderPlace {
  company: string | null; address: string | null; postal_code: string | null; city: string | null; country: string | null;
  date: string | null; time_from: string | null; time_to: string | null; contact_name: string | null; contact_phone: string | null;
}
export interface PurchaseOrder {
  readable: boolean; is_order: boolean; client_name: string | null; client_siret: string | null; order_reference: string | null;
  pickup: OrderPlace; delivery: OrderPlace;
  goods: { description: string | null; weight_kg: number | null; pallets: number | null; loading_meters: number | null; volume_m3: number | null; packages: number | null; adr: boolean | null };
  price_ht: number | null; currency: string | null; vehicle: string | null; notes: string;
}

/** « 12 rue X, 31000 Toulouse » à partir des morceaux lus (vide si rien). */
export const placeAddress = (p?: OrderPlace | null) =>
  p ? [p.address, [p.postal_code, p.city].filter(Boolean).join(' '), p.country && p.country.toUpperCase() !== 'FR' ? p.country : null].filter(Boolean).join(', ') : '';

/** Notes reprises sur la prestation : référence, créneaux, contacts, marchandise, consignes. */
export function orderNotes(o: PurchaseOrder): string {
  const slot = (p: OrderPlace) => [p.time_from, p.time_to].filter(Boolean).join('–');
  const who = (p: OrderPlace) => [p.contact_name, p.contact_phone].filter(Boolean).join(' ');
  const g = o.goods;
  const goods = [g.description, g.pallets ? `${g.pallets} palettes` : null, g.packages ? `${g.packages} colis` : null, g.loading_meters ? `${g.loading_meters} m de plancher` : null, g.volume_m3 ? `${g.volume_m3} m³` : null, g.adr ? 'ADR' : null].filter(Boolean).join(', ');
  return [
    o.order_reference ? `Réf. commande : ${o.order_reference}` : null,
    slot(o.pickup) ? `Chargement ${slot(o.pickup)}` : null,
    who(o.pickup) ? `Contact chargement : ${who(o.pickup)}` : null,
    slot(o.delivery) ? `Livraison ${slot(o.delivery)}` : null,
    who(o.delivery) ? `Contact livraison : ${who(o.delivery)}` : null,
    goods ? `Marchandise : ${goods}` : null,
    o.vehicle ? `Véhicule demandé : ${o.vehicle}` : null,
    o.notes?.trim() || null,
  ].filter(Boolean).join('\n');
}

const readFile = (f: File) => new Promise<string>((res, rej) => {
  const r = new FileReader();
  r.onload = () => res(String(r.result));
  r.onerror = () => rej(new Error('Lecture du fichier impossible'));
  r.readAsDataURL(f);
});

export function PurchaseOrderImportDialog({ open, onOpenChange, licenseId, onRead, target }: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  licenseId: string | null | undefined;
  onRead: (order: PurchaseOrder) => void;
  /** « l'affrètement », « la tournée ». */
  target: string;
}) {
  const input = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);

  const pick = async (f: File | undefined) => {
    if (!f) return;
    if (!licenseId) return toast.error(t("Société inconnue"));
    if (f.size > 5_500_000) return toast.error(t("Fichier trop lourd (5 Mo maximum)."));
    setBusy(true);
    try {
      const data_url = await readFile(f);
      const { data, error } = await supabase.functions.invoke('read-purchase-order', { body: { license_id: licenseId, file_name: f.name, data_url } });
      const res = data as { ok?: boolean; error?: string; order?: PurchaseOrder; warnings?: string[] } | null;
      if (error || !res?.ok || !res.order) {
        const msg = res?.error || (error ? t("La lecture automatique n'est pas encore disponible.") : 'Lecture impossible');
        toast.error(msg);
        return;
      }
      (res.warnings ?? []).forEach((w) => toast.warning(w));
      toast.success(t("Bon de commande lu : vérifiez les champs avant d'enregistrer"));
      onOpenChange(false);
      onRead(res.order);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Sparkles className="h-4 w-4 text-primary" /> {t("Depuis un bon de commande")}</DialogTitle>
          <DialogDescription>{t("Déposez le bon de commande reçu du client (PDF ou photo). Il est lu automatiquement et")} {target} {t("s'ouvre prérempli : vous vérifiez, puis vous enregistrez.")}</DialogDescription>
        </DialogHeader>
        <button
          type="button"
          disabled={busy}
          onClick={() => input.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => { e.preventDefault(); void pick(e.dataTransfer.files?.[0]); }}
          className="flex w-full flex-col items-center gap-2 rounded-lg border-2 border-dashed p-8 text-sm text-muted-foreground hover:bg-muted/40 disabled:opacity-60"
        >
          {busy ? <Loader2 className="h-6 w-6 animate-spin" /> : <FileUp className="h-6 w-6" />}
          {busy ? t("Lecture en cours (quelques secondes)…") : t("Cliquez ou déposez le fichier ici")}
        </button>
        <input ref={input} type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => void pick(e.target.files?.[0])} />
        <p className="text-[11px] text-muted-foreground">{t("Rien n'est enregistré sans votre validation. Un champ illisible reste vide.")}</p>
        <div className="flex justify-end"><Button variant="ghost" disabled={busy} onClick={() => onOpenChange(false)}>{t("Annuler")}</Button></div>
      </DialogContent>
    </Dialog>
  );
}

export default PurchaseOrderImportDialog;
