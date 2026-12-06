/**
 * Comptabilité › Expert-comptable : connexion Pennylane. Les factures et avoirs du mois
 * (Factur-X, les mêmes que dans le dossier comptable) partent dans le Pennylane de la
 * société ; chaque document n'est envoyé qu'une fois. La clé d'API reste côté serveur.
 * Fichier IDENTIQUE dans OptiFret, OptiFlow et OptiXpress (src/components/accounting/PennylaneCard.tsx).
 */
import { useCallback, useEffect, useState } from 'react';
import { Link2, Loader2, Send, Unplug } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';
import type { ZipEntry } from '@/lib/zip';
import { t } from '@/lib/i18n';

interface Status { connected: boolean; label: string | null; connected_at: string | null; last_sent_at: string | null; last_error: string | null; sent_count: number }
type Rpc = (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>;

/** Factures et avoirs PDF (Factur-X) parmi les fichiers du dossier comptable. */
export const invoiceFiles = (files: ZipEntry[]) => files.filter((f) => /^(factures|avoirs)\/.+\.pdf$/i.test(f.name));

const toBase64 = (d: ZipEntry['data']) => {
  const bytes = typeof d === 'string' ? new TextEncoder().encode(d) : d;
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
const fr = (iso?: string | null) => (iso ? new Date(iso).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : '—');

/** Facture d'achat avec son PDF d'origine (ex. facture d'un transporteur sous-traitant). */
/** Pennylane retiré pour le moment (décision de Yanis, 6/12/2026) : passer à true pour le remettre. */
export const PENNYLANE_ENABLED = false;

export interface PurchaseDoc {
  key: string; pdf: Uint8Array; fileName: string; supplier: string; supplierSiren?: string | null;
  number: string; date: string; deadline: string; ht: number; tax: number; ttc: number;
}

export function PennylaneCard({ licenseId, period, periodLabel, buildFiles, buildPurchases }: {
  licenseId: string | null | undefined;
  period: string;
  periodLabel: string;
  buildFiles: (period: string) => Promise<{ files: ZipEntry[] }>;
  /** Factures d'achat du mois avec leur PDF (OptiFret : factures des transporteurs). */
  buildPurchases?: (period: string) => Promise<PurchaseDoc[]>;
}) {
  const [status, setStatus] = useState<Status | null>(null);
  const [missing, setMissing] = useState(false);
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState<'connect' | 'send' | 'off' | null>(null);
  const [progress, setProgress] = useState('');

  const load = useCallback(async () => {
    if (!licenseId) return;
    const { data, error } = await (supabase.rpc as unknown as Rpc)('pennylane_status', { p_license_id: licenseId });
    if (error) { setMissing(true); return; }
    setStatus((data as Status | null) ?? null);
  }, [licenseId]);
  useEffect(() => { void load(); }, [load]);

  const call = async (body: Record<string, unknown>) => {
    const { data, error } = await supabase.functions.invoke('pennylane', { body: { license_id: licenseId, ...body } });
    const res = data as { ok?: boolean; error?: string; already?: boolean; label?: string } | null;
    if (error && !res) throw new Error("La connexion Pennylane n'est pas encore disponible.");
    if (!res?.ok) throw new Error(res?.error || 'Erreur Pennylane');
    return res;
  };

  const connect = async () => {
    setBusy('connect');
    try {
      const r = await call({ action: 'connect', token: token.trim() });
      setToken('');
      toast.success(t("Pennylane connecté ({0})", r.label));
      await load();
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(null); }
  };

  const disconnect = async () => {
    setBusy('off');
    try { await call({ action: 'disconnect' }); toast.success(t("Pennylane déconnecté")); await load(); }
    catch (e) { toast.error((e as Error).message); } finally { setBusy(null); }
  };

  const send = async () => {
    setBusy('send');
    let sent = 0, already = 0, failed = 0;
    try {
      const docs = invoiceFiles((await buildFiles(period)).files);
      const purchases = buildPurchases ? await buildPurchases(period) : [];
      if (!docs.length && !purchases.length) { toast.info(t("Aucune facture en {0}.", periodLabel)); return; }
      const jobs: { label: string; body: Record<string, unknown> }[] = [
        ...docs.map((d) => ({ label: d.name.split('/').pop() || d.name, body: { action: 'send', name: `${period}/${d.name}`, pdf_base64: toBase64(d.data) } })),
        ...purchases.map((p) => ({
          label: `${p.supplier} n° ${p.number}`,
          body: { action: 'send-supplier', name: `achats/${p.key}`, pdf_base64: toBase64(p.pdf), supplier_name: p.supplier, supplier_siren: p.supplierSiren ?? null,
            invoice_number: p.number, date: p.date, deadline: p.deadline, amount_ht: p.ht, tax: p.tax, total: p.ttc },
        })),
      ];
      for (const [i, j] of jobs.entries()) {
        setProgress(`${i + 1} / ${jobs.length}`);
        try {
          const r = await call(j.body);
          if (r.already) already += 1; else sent += 1;
        } catch (e) {
          failed += 1;
          if (failed === 1) toast.error(`${j.label} : ${(e as Error).message}`);
        }
      }
      const parts = [`${sent} envoyé${sent > 1 ? 's' : ''}`, already ? `${already} déjà dans Pennylane` : '', failed ? `${failed} en erreur` : ''].filter(Boolean);
      (failed ? toast.warning : toast.success)(`Pennylane — ${periodLabel} : ${parts.join(', ')}`);
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(null); setProgress(''); void load(); }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base"><Link2 className="h-4 w-4" /> {t("Pennylane")}</CardTitle>
        <CardDescription>{t("Envoyez vos factures et avoirs (Factur-X)")}{buildPurchases ? t(", et les factures de vos transporteurs dont le PDF est joint,") : ''} {t("directement dans votre Pennylane : votre expert-comptable n'a plus rien à ressaisir. Le FEC reste dans le dossier du mois : Pennylane tient sa propre comptabilité.")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {missing ? (
          <p className="text-sm text-muted-foreground">{t("La connexion Pennylane arrive avec la prochaine mise à jour.")}</p>
        ) : status?.connected ? (
          <>
            <div className="text-sm">
              <p>{t("Connecté à")} <b>{status.label}</b> {t("depuis le")} {fr(status.connected_at)}.</p>
              <p className="text-muted-foreground">{status.sent_count} document{status.sent_count > 1 ? 's' : ''} {t("envoyé")}{status.sent_count > 1 ? 's' : ''} · dernier envoi : {fr(status.last_sent_at)}</p>
              {status.last_error && <p className="mt-1 text-destructive">{t("Dernière erreur :")} {status.last_error}</p>}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button className="gap-2" disabled={!!busy || !/^\d{4}-\d{2}$/.test(period)} onClick={() => void send()}>
                {busy === 'send' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                {t("Envoyer les factures de")} {periodLabel}{progress ? ` (${progress})` : ''}
              </Button>
              <Button variant="ghost" className="gap-2 text-destructive" disabled={!!busy} onClick={() => void disconnect()}>
                <Unplug className="h-4 w-4" /> {t("Déconnecter")}
              </Button>
            </div>
          </>
        ) : (
          <div className="space-y-2">
            <Label htmlFor="pl-token">{t("Clé d'API Pennylane")}</Label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input id="pl-token" type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} placeholder={t("Collez la clé générée dans Pennylane")} />
              <Button className="gap-2" disabled={!!busy || token.trim().length < 20} onClick={() => void connect()}>
                {busy === 'connect' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />} Connecter
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">{t("Dans Pennylane : Paramètres › Connectivité › Développeurs › Générer un token, avec les droits « Factures clients »")}{buildPurchases ? t(", « Factures fournisseurs » et « Fournisseurs »") : ''} {t("en lecture et écriture. La clé est conservée sur nos serveurs et n'est plus jamais affichée.")}</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default PennylaneCard;
