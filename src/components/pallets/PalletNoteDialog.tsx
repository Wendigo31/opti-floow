import { useEffect, useState } from 'react';
import { FileText, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { PALLET_TYPES } from '@/lib/pallets';
import type { NewPalletMovement } from '@/hooks/usePallets';
import { nextPalletNoteNumber, noteText, openPalletNotePdf } from '@/lib/palletNotePdf';
import { t } from '@/lib/i18n';

type Qty = Record<string, { given: number; returned: number }>;

/**
 * Bon d'échange de palettes : formulaire → PDF à imprimer (deux exemplaires, signatures à la main)
 * et enregistrement des échanges dans le compte palettes (pas de double saisie).
 */
export function PalletNoteDialog({
  open,
  onOpenChange,
  clients,
  company,
  existingNotes,
  onSave,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  clients: { id: string; name: string }[];
  company: { name?: string; address?: string };
  /** Remarques des échanges déjà enregistrés (pour numéroter le bon). */
  existingNotes: (string | null)[];
  onSave: (m: NewPalletMovement) => Promise<void>;
}) {
  const today = new Date().toISOString().slice(0, 10);
  const empty = (): Qty => Object.fromEntries(PALLET_TYPES.map((p) => [p, { given: 0, returned: 0 }]));
  const [date, setDate] = useState(today);
  const [clientId, setClientId] = useState('');
  const [site, setSite] = useState('');
  const [driver, setDriver] = useState('');
  const [vehicle, setVehicle] = useState('');
  const [reference, setReference] = useState('');
  const [obs, setObs] = useState('');
  const [qty, setQty] = useState<Qty>(empty);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setDate(today); setClientId(''); setSite(''); setDriver(''); setVehicle(''); setReference(''); setObs('');
    setQty(empty()); setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const int = (v: string) => Math.max(0, Math.floor(Number(v) || 0));
  const lines = PALLET_TYPES.map((type) => ({ type, ...qty[type] })).filter((l) => l.given > 0 || l.returned > 0);
  const valid = !!clientId && lines.length > 0;

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const number = nextPalletNoteNumber(existingNotes, date);
      const note = noteText(number, driver.trim() || null, vehicle.trim() || null, obs.trim() || null);
      for (const l of lines) {
        await onSave({
          client_id: clientId, movement_date: date, pallet_type: l.type, given: l.given, returned: l.returned,
          site: site.trim() || null, reference: reference.trim() || null, note,
        });
      }
      openPalletNotePdf({
        number, date, company, client: clients.find((c) => c.id === clientId)?.name ?? '',
        site: site.trim() || null, driver: driver.trim() || null, vehicle: vehicle.trim() || null,
        reference: reference.trim() || null, lines, note: obs.trim() || null,
      });
      onOpenChange(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("Bon de palettes")}</DialogTitle>
          <DialogDescription>{t("Le bon s'imprime en deux exemplaires, à signer à la main par le conducteur et le client. L'échange est enregistré dans le compte palettes.")}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>{t("Client")}</Label>
              <Select value={clientId} onValueChange={setClientId}>
                <SelectTrigger aria-label={t("Client")}><SelectValue placeholder={t("Choisir un client")} /></SelectTrigger>
                <SelectContent>{clients.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="bp-date">{t("Date")}</Label>
              <Input id="bp-date" type="date" value={date} onChange={(e) => setDate(e.target.value || today)} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="bp-site">{t("Lieu (facultatif)")}</Label>
            <Input id="bp-site" value={site} onChange={(e) => setSite(e.target.value)} placeholder={t("Entrepôt, quai, magasin…")} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="bp-driver">{t("Conducteur")}</Label>
              <Input id="bp-driver" value={driver} onChange={(e) => setDriver(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="bp-vehicle">{t("Véhicule")}</Label>
              <Input id="bp-vehicle" value={vehicle} onChange={(e) => setVehicle(e.target.value)} placeholder="AB-123-CD" />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="bp-ref">{t("Référence (facultatif)")}</Label>
            <Input id="bp-ref" value={reference} onChange={(e) => setReference(e.target.value)} placeholder={t("N° d'affrètement, bon de livraison…")} />
          </div>
          <div className="rounded-lg border">
            <div className="grid grid-cols-[1fr_6rem_6rem] gap-2 border-b bg-muted/40 px-3 py-2 text-xs font-medium text-muted-foreground">
              <span>{t("Type")}</span><span>{t("Remises")}</span><span>{t("Reprises")}</span>
            </div>
            {PALLET_TYPES.map((type) => (
              <div key={type} className="grid grid-cols-[1fr_6rem_6rem] items-center gap-2 px-3 py-1.5">
                <span className="text-sm">{type}</span>
                <Input aria-label={`${type} ${t("Remises")}`} inputMode="numeric" value={qty[type]?.given || ''} placeholder="0"
                  onChange={(e) => setQty({ ...qty, [type]: { ...qty[type], given: int(e.target.value) } })} />
                <Input aria-label={`${type} ${t("Reprises")}`} inputMode="numeric" value={qty[type]?.returned || ''} placeholder="0"
                  onChange={(e) => setQty({ ...qty, [type]: { ...qty[type], returned: int(e.target.value) } })} />
              </div>
            ))}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="bp-obs">{t("Observations (facultatif)")}</Label>
            <Textarea id="bp-obs" rows={2} value={obs} onChange={(e) => setObs(e.target.value)} placeholder={t("Palettes abîmées, refus, réserves…")} />
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>{t("Annuler")}</Button>
          <Button onClick={() => void submit()} disabled={!valid || busy} className="gap-2">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
            {t("Enregistrer et imprimer")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
