/**
 * Relevé mensuel à valider : avant de facturer, on envoie au donneur d'ordre la liste des
 * tournées du mois. Il ouvre le lien (page publique /releve, sans compte) et valide ou
 * conteste. On facture ensuite sereinement, sans litige sur les quantités.
 */
import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Copy, Loader2, Mail, MessageSquareWarning, Send } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { supabase } from '@/integrations/supabase/client';
import { useLicenseContext } from '@/context/LicenseContext';
import { useClients } from '@/hooks/useClients';
import { useRateCards } from '@/hooks/useRateCards';
import { useBillableWork } from '@/hooks/useBillableWork';
import { formatEuro } from '@/lib/invoices';
import { t, dateLocale } from '@/lib/i18n';

export interface StatementLine { date: string; label: string; km: number | null; price: number }
interface Statement {
  id: string; client_id: string | null; client_name: string; period_start: string; period_end: string;
  total_ht: number; token: string; status: 'sent' | 'validated' | 'contested';
  answer_name: string | null; answer_comment: string | null; answered_at: string | null; created_at: string;
}

type Res<T> = Promise<{ data: T | null; error: { message: string } | null }>;
const db = supabase as unknown as {
  from: (tt: string) => {
    select: (c: string) => { eq: (k: string, v: string) => { order: (k: string, o: { ascending: boolean }) => Res<Statement[]> } };
    insert: (row: Record<string, unknown>) => { select: (c: string) => { single: () => Res<Statement> } };
  };
};

export const statementUrl = (token: string, origin = typeof window !== 'undefined' ? window.location.origin : 'https://opti-flow.app') => `${origin}/releve?token=${token}`;

const previousMonth = () => {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};
const bounds = (ym: string) => {
  const [y, m] = ym.split('-').map(Number);
  return { start: `${ym}-01`, end: `${ym}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}` };
};
const STATUS: Record<Statement['status'], { label: string; cls: string }> = {
  sent: { label: t("En attente"), cls: 'bg-sky-500/15 text-sky-700' },
  validated: { label: t("Validé"), cls: 'bg-emerald-500/15 text-emerald-700' },
  contested: { label: t("Contesté"), cls: 'bg-destructive/15 text-destructive' },
};

export function StatementsTab() {
  const { licenseId } = useLicenseContext();
  const { clients } = useClients();
  const { cards } = useRateCards(licenseId);
  const [clientId, setClientId] = useState('');
  const [month, setMonth] = useState(previousMonth);
  const [list, setList] = useState<Statement[] | null>(null);
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState(false);
  const { start, end } = bounds(month);
  const work = useBillableWork(clientId || null, start, end, clientId ? cards.get(clientId) : undefined);
  const client = clients.find((c) => c.id === clientId);
  const lines: StatementLine[] = useMemo(
    // Un trajet de l'historique le même jour qu'une tournée du planning (« doublon ? ») n'est pas compté deux fois.
    () => (work.data ?? []).filter((w) => w.status !== 'planned' && !w.maybeDuplicate).map((w) => ({ date: w.date, label: w.label, km: w.km, price: w.price })),
    [work.data],
  );
  const total = Math.round(lines.reduce((s, l) => s + (l.price || 0), 0) * 100) / 100;

  const load = async () => {
    if (!licenseId) return;
    const { data, error } = await db.from('client_statements').select('id, client_id, client_name, period_start, period_end, total_ht, token, status, answer_name, answer_comment, answered_at, created_at').eq('license_id', licenseId).order('created_at', { ascending: false });
    if (error) { setMissing(true); setList([]); return; }
    setList(data ?? []);
  };
  useEffect(() => { void load(); }, [licenseId]); // eslint-disable-line react-hooks/exhaustive-deps

  const send = (s: Statement, email?: string | null) => {
    const url = statementUrl(s.token);
    const period = new Date(`${s.period_start}T00:00`).toLocaleDateString(dateLocale(), { month: 'long', year: 'numeric' });
    const body = `Bonjour,\n\nVoici le relevé de nos prestations de ${period} (${formatEuro(Number(s.total_ht))} HT).\nMerci de le valider ou de nous signaler un écart avant facturation :\n${url}\n\nCordialement`;
    void navigator.clipboard?.writeText(url).catch(() => undefined);
    window.location.href = `mailto:${encodeURIComponent(email || '')}?subject=${encodeURIComponent(`Relevé de prestations — ${period}`)}&body=${encodeURIComponent(body)}`;
  };

  const create = async () => {
    if (!licenseId || !client) return toast.error(t("Choisissez le client"));
    if (!lines.length) return toast.error(t("Aucune tournée réalisée sur ce mois"));
    // Un seul relevé en cours par client et par mois ; on peut en refaire un si le précédent a été contesté.
    const already = (list ?? []).find((x) => x.client_id === client.id && x.period_start === start && x.status !== 'contested');
    if (already) return toast.error(t("Un relevé existe déjà pour ce client et ce mois : renvoyez-le depuis la liste"));
    setBusy(true);
    const { data, error } = await db.from('client_statements').insert({
      license_id: licenseId, client_id: client.id, client_name: client.company || client.name,
      period_start: start, period_end: end, lines, total_ht: total,
    }).select('id, client_id, client_name, period_start, period_end, total_ht, token, status, answer_name, answer_comment, answered_at, created_at').single();
    setBusy(false);
    if (error || !data) return toast.error(missing ? t("Les relevés arrivent avec la prochaine mise à jour de la base.") : error?.message || t("Échec"));
    toast.success(t("Relevé créé, lien copié"));
    send(data, client.email);
    void load();
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("Envoyer un relevé à valider")}</CardTitle>
          <CardDescription>{t("Le client reçoit la liste des tournées du mois et la valide ou la conteste en un clic, sans compte. Vous facturez ensuite sans discussion sur les quantités.")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label>{t("Client")}</Label>
              <Select value={clientId} onValueChange={setClientId}>
                <SelectTrigger aria-label={t("Client")}><SelectValue placeholder={t("Choisir…")} /></SelectTrigger>
                <SelectContent>{clients.map((c) => <SelectItem key={c.id} value={c.id}>{c.company || c.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="stmt-month">{t("Mois")}</Label>
              <Input id="stmt-month" type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
            </div>
            <div className="flex items-end">
              <Button className="w-full gap-2" disabled={busy || !clientId || !lines.length} onClick={() => void create()}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} {t("Envoyer le relevé (")}{lines.length})
              </Button>
            </div>
          </div>
          {clientId && (
            <p className="text-sm text-muted-foreground">
              {work.isLoading ? t("Chargement des tournées…") : t("{0} tournée(s) réalisée(s) · {1} HT", lines.length, formatEuro(total))}
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="overflow-x-auto p-0">
          <Table>
            <TableHeader>
              <TableRow><TableHead>{t("Client")}</TableHead><TableHead>{t("Mois")}</TableHead><TableHead className="text-right">{t("Total HT")}</TableHead><TableHead>{t("Réponse")}</TableHead><TableHead /></TableRow>
            </TableHeader>
            <TableBody>
              {missing || !list?.length ? (
                <TableRow><TableCell colSpan={5} className="py-6 text-center text-sm text-muted-foreground">{missing ? t("Les relevés arrivent avec la prochaine mise à jour de la base.") : t("Aucun relevé envoyé pour le moment.")}</TableCell></TableRow>
              ) : list.map((s) => (
                <TableRow key={s.id}>
                  <TableCell className="font-medium">{s.client_name}</TableCell>
                  <TableCell>{new Date(`${s.period_start}T00:00`).toLocaleDateString(dateLocale(), { month: 'long', year: 'numeric' })}</TableCell>
                  <TableCell className="text-right">{formatEuro(Number(s.total_ht))}</TableCell>
                  <TableCell>
                    <Badge variant="secondary" className={STATUS[s.status].cls}>
                      {s.status === 'validated' ? <CheckCircle2 className="mr-1 h-3 w-3" /> : s.status === 'contested' ? <MessageSquareWarning className="mr-1 h-3 w-3" /> : null}
                      {STATUS[s.status].label}
                    </Badge>
                    {s.answer_name && <span className="ml-2 text-xs text-muted-foreground">{t("par {0}", s.answer_name)}{s.answered_at ? ` ${t("le {0}", new Date(s.answered_at).toLocaleDateString(dateLocale()))}` : ''}</span>}
                    {s.answer_comment && <p className="mt-1 text-xs italic text-muted-foreground">« {s.answer_comment} »</p>}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-right">
                    <Button size="icon" variant="ghost" title={t("Copier le lien")} aria-label={t("Copier le lien du relevé")} onClick={() => { void navigator.clipboard?.writeText(statementUrl(s.token)); toast.success(t("Lien copié")); }}><Copy className="h-4 w-4" /></Button>
                    {s.status === 'sent' && <Button size="icon" variant="ghost" title={t("Renvoyer")} aria-label={t("Renvoyer le relevé")} onClick={() => send(s, clients.find((c) => c.id === s.client_id)?.email)}><Mail className="h-4 w-4" /></Button>}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

export default StatementsTab;
