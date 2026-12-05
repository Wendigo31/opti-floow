import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Loader2, Pencil, Plus, Trash2, Wrench } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { supabase } from '@/integrations/supabase/client';
import { useVehicleDowntimes, type DowntimeInput } from '@/hooks/useVehicleDowntimes';
import {
  DOWNTIME_REASONS, downtimeStatus, downtimesFor, frDate, reasonLabel, todayIso,
  type DowntimeReason, type DowntimeStatus, type VehicleDowntime,
} from '@/lib/downtimes';
import { t } from '@/lib/i18n';

export interface FleetAsset {
  id: string;
  type: 'vehicle' | 'trailer';
  label: string;
}

const STATUS: Record<DowntimeStatus, { label: string; cls: string }> = {
  en_cours: { label: t("Immobilisé"), cls: 'bg-red-500/10 text-red-700 border-red-500/30 dark:text-red-300' },
  a_venir: { label: t("À venir"), cls: 'bg-amber-500/10 text-amber-700 border-amber-500/30 dark:text-amber-300' },
  terminee: { label: t("Remis en service"), cls: 'bg-emerald-500/10 text-emerald-700 border-emerald-500/30 dark:text-emerald-300' },
};

type Filter = 'actives' | 'terminee' | 'toutes';

/**
 * Gestion de parc › Immobilisations : véhicules et remorques immobilisés (raison, informations,
 * dates, personne qui immobilise). Le planning signale les véhicules immobilisés.
 * Fichier commun aux 3 logiciels.
 */
export function DowntimesPanel({
  licenseId,
  assets,
  canEdit = true,
  showTitle = true,
}: {
  licenseId: string | null | undefined;
  assets: FleetAsset[];
  /** Saisie réservée à la Direction et à l'Exploitation (la base le vérifie aussi). */
  canEdit?: boolean;
  showTitle?: boolean;
}) {
  const d = useVehicleDowntimes(licenseId);
  const [filter, setFilter] = useState<Filter>('actives');
  const [editing, setEditing] = useState<VehicleDowntime | null>(null);
  const [open, setOpen] = useState(false);
  const today = todayIso();
  const labelOf = useMemo(() => new Map(assets.map((a) => [a.id, a.label])), [assets]);
  const name = (x: VehicleDowntime) => labelOf.get(x.asset_id) ?? x.asset_label ?? '—';

  const rows = d.downtimes.filter((x) => {
    const s = downtimeStatus(x, today);
    return filter === 'toutes' || (filter === 'terminee' ? s === 'terminee' : s !== 'terminee');
  });
  const current = d.downtimes.filter((x) => downtimeStatus(x, today) === 'en_cours');
  const upcoming = d.downtimes.filter((x) => downtimeStatus(x, today) === 'a_venir');

  const backInService = async (x: VehicleDowntime) => {
    // Fin la veille si l'immobilisation commence aujourd'hui ou avant : le véhicule roule dès aujourd'hui.
    const yesterday = new Date(`${today}T12:00:00`);
    yesterday.setDate(yesterday.getDate() - 1);
    const end = x.start_date >= today ? x.start_date : yesterday.toLocaleDateString('sv-SE');
    try {
      await d.update(x.id, { end_date: end });
      toast.success(`${name(x)} : ${t("remis en service")}`);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        {showTitle ? (
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold"><Wrench className="h-6 w-6 text-primary" /> {t("Immobilisations")}</h1>
            <p className="text-sm text-muted-foreground">{t("Véhicules et remorques immobilisés : ils sont signalés dans le planning.")}</p>
          </div>
        ) : <span />}
        {canEdit && (
          <Button className="gap-2" onClick={() => { setEditing(null); setOpen(true); }} disabled={!d.available || !assets.length}>
            <Plus className="h-4 w-4" /> {t("Immobiliser un véhicule")}
          </Button>
        )}
      </div>
      {!d.available && <p className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-sm">{t("Les immobilisations seront disponibles après la prochaine mise à jour de votre espace.")}</p>}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">{t("Immobilisés aujourd'hui")}</p><p className={`text-2xl font-bold ${current.length ? 'text-red-600' : ''}`}>{current.length}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">{t("À venir")}</p><p className="text-2xl font-bold text-amber-600">{upcoming.length}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">{t("Disponibles")}</p><p className="text-2xl font-bold text-emerald-600">{Math.max(0, assets.length - new Set(current.map((x) => x.asset_id)).size)} / {assets.length}</p></CardContent></Card>
      </div>

      <div className="flex flex-wrap gap-2">
        {([['actives', t("En cours et à venir")], ['terminee', t("Terminées")], ['toutes', t("Toutes")]] as [Filter, string][]).map(([v, l]) => (
          <Button key={v} size="sm" variant={filter === v ? 'default' : 'outline'} onClick={() => setFilter(v)}>{l}</Button>
        ))}
      </div>

      <Card>
        <CardContent className="overflow-x-auto p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("Véhicule")}</TableHead><TableHead>{t("Raison")}</TableHead><TableHead>{t("Période")}</TableHead>
                <TableHead className="hidden md:table-cell">{t("Informations")}</TableHead><TableHead className="hidden lg:table-cell">{t("Immobilisé par")}</TableHead>
                <TableHead>{t("Statut")}</TableHead>{canEdit && <TableHead />}
              </TableRow>
            </TableHeader>
            <TableBody>
              {!rows.length ? (
                <TableRow><TableCell colSpan={7} className="py-8 text-center text-muted-foreground">{t("Aucune immobilisation.")}</TableCell></TableRow>
              ) : rows.map((x) => {
                const s = downtimeStatus(x, today);
                return (
                  <TableRow key={x.id}>
                    <TableCell className="font-medium">{name(x)}<span className="block text-xs font-normal text-muted-foreground">{x.asset_type === 'trailer' ? t("Remorque") : t("Véhicule")}</span></TableCell>
                    <TableCell>{t(reasonLabel(x.reason))}</TableCell>
                    <TableCell className="whitespace-nowrap">{frDate(x.start_date)} → {x.end_date ? frDate(x.end_date) : t("nouvel ordre")}</TableCell>
                    <TableCell className="hidden max-w-xs md:table-cell"><span className="line-clamp-2 text-sm text-muted-foreground">{x.info || '—'}</span></TableCell>
                    <TableCell className="hidden lg:table-cell text-sm">{x.declared_by || '—'}</TableCell>
                    <TableCell><Badge variant="outline" className={STATUS[s].cls}>{t(STATUS[s].label)}</Badge></TableCell>
                    {canEdit && (
                      <TableCell className="whitespace-nowrap text-right">
                        {s === 'en_cours' && (
                          <Button size="sm" variant="outline" className="mr-1 gap-1" onClick={() => void backInService(x)}>
                            <CheckCircle2 className="h-4 w-4" /> {t("Remettre en service")}
                          </Button>
                        )}
                        <Button size="icon" variant="ghost" aria-label={t("Modifier")} onClick={() => { setEditing(x); setOpen(true); }}><Pencil className="h-4 w-4" /></Button>
                        <Button size="icon" variant="ghost" aria-label={t("Supprimer")} onClick={() => window.confirm(t("Supprimer cette immobilisation ?")) && void d.remove(x.id).catch((e) => toast.error((e as Error).message))}>
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </TableCell>
                    )}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <DowntimeDialog
        open={open}
        onOpenChange={setOpen}
        assets={assets}
        editing={editing}
        existing={d.downtimes}
        onSave={async (input) => {
          if (editing) await d.update(editing.id, input);
          else await d.add(input);
          toast.success(editing ? t("Immobilisation modifiée") : t("Véhicule immobilisé : il est signalé dans le planning"));
        }}
      />
    </div>
  );
}

function DowntimeDialog({
  open, onOpenChange, assets, editing, existing, onSave,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  assets: FleetAsset[];
  editing: VehicleDowntime | null;
  existing: VehicleDowntime[];
  onSave: (d: DowntimeInput) => Promise<void>;
}) {
  const today = todayIso();
  const [assetId, setAssetId] = useState('');
  const [reason, setReason] = useState<DowntimeReason>('panne');
  const [info, setInfo] = useState('');
  const [start, setStart] = useState(today);
  const [end, setEnd] = useState('');
  const [by, setBy] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setAssetId(editing?.asset_id ?? '');
    setReason(editing?.reason ?? 'panne');
    setInfo(editing?.info ?? '');
    setStart(editing?.start_date ?? today);
    setEnd(editing?.end_date ?? '');
    setBy(editing?.declared_by ?? '');
    setError(null);
    if (!editing) {
      // Par défaut : la personne connectée.
      void supabase.auth.getUser().then(({ data }) => {
        const u = data.user;
        const meta = (u?.user_metadata ?? {}) as Record<string, unknown>;
        const n = (meta.full_name || meta.display_name || meta.name || u?.email || '') as string;
        setBy((b) => b || n);
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editing]);

  const asset = assets.find((a) => a.id === assetId);
  const clash = assetId
    ? downtimesFor(existing.filter((x) => x.id !== editing?.id), assetId, start, end || '9999-12-31')
    : [];
  const valid = !!asset && !!start && (!end || end >= start) && !!by.trim();
  const vehicles = assets.filter((a) => a.type === 'vehicle');
  const trailers = assets.filter((a) => a.type === 'trailer');

  const submit = async () => {
    if (!asset) return;
    setBusy(true);
    setError(null);
    try {
      await onSave({
        asset_type: asset.type, asset_id: asset.id, asset_label: asset.label, reason,
        info: info.trim() || null, start_date: start, end_date: end || null, declared_by: by.trim() || null,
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
          <DialogTitle>{editing ? t("Modifier l'immobilisation") : t("Immobiliser un véhicule")}</DialogTitle>
          <DialogDescription>{t("Le véhicule est signalé comme indisponible dans le planning sur ces dates.")}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>{t("Véhicule ou remorque")}</Label>
            <Select value={assetId} onValueChange={setAssetId}>
              <SelectTrigger aria-label={t("Véhicule ou remorque")}><SelectValue placeholder={t("Choisir")} /></SelectTrigger>
              <SelectContent>
                {!!vehicles.length && <SelectGroup><SelectLabel>{t("Véhicules")}</SelectLabel>{vehicles.map((a) => <SelectItem key={a.id} value={a.id}>{a.label}</SelectItem>)}</SelectGroup>}
                {!!trailers.length && <SelectGroup><SelectLabel>{t("Remorques")}</SelectLabel>{trailers.map((a) => <SelectItem key={a.id} value={a.id}>{a.label}</SelectItem>)}</SelectGroup>}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>{t("Raison")}</Label>
            <Select value={reason} onValueChange={(v) => setReason(v as DowntimeReason)}>
              <SelectTrigger aria-label={t("Raison")}><SelectValue /></SelectTrigger>
              <SelectContent>{DOWNTIME_REASONS.map((r) => <SelectItem key={r.value} value={r.value}>{t(r.label)}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="dt-start">{t("Immobilisé du")}</Label>
              <Input id="dt-start" type="date" value={start} onChange={(e) => setStart(e.target.value || today)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="dt-end">{t("Au (vide = nouvel ordre)")}</Label>
              <Input id="dt-end" type="date" min={start} value={end} onChange={(e) => setEnd(e.target.value)} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="dt-info">{t("Informations")}</Label>
            <Textarea id="dt-info" rows={3} value={info} onChange={(e) => setInfo(e.target.value)}
              placeholder={t("Ce qu'il y a précisément : symptôme, pièce, garage, n° de dossier, retour prévu…")} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="dt-by">{t("Immobilisé par")}</Label>
            <Input id="dt-by" value={by} onChange={(e) => setBy(e.target.value)} />
          </div>
          {!!clash.length && (
            <p className="rounded-md border border-amber-500/30 bg-amber-500/5 p-2 text-sm">
              {t("Déjà immobilisé sur une partie de ces dates")} : {clash.map((c) => `${t(reasonLabel(c.reason))} (${frDate(c.start_date)} → ${c.end_date ? frDate(c.end_date) : t("nouvel ordre")})`).join(', ')}
            </p>
          )}
          {error && <p className="text-sm text-destructive">{error}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>{t("Annuler")}</Button>
          <Button onClick={() => void submit()} disabled={!valid || busy} className="gap-2">
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}{t("Enregistrer")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
