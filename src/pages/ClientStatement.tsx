/**
 * Page publique /releve?token=… : le donneur d'ordre consulte le relevé mensuel des
 * tournées et le valide ou le conteste (nom tapé, commentaire). Pas de compte requis ;
 * une seule réponse par relevé (fonctions statement_view / statement_answer).
 */
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Loader2, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { supabase } from '@/integrations/supabase/client';
import { t, dateLocale } from '@/lib/i18n';

interface Line { date: string; label: string; km: number | null; price: number }
interface View {
  company: string; client: string; period_start: string; period_end: string; lines: Line[]; total_ht: number;
  status: 'sent' | 'validated' | 'contested'; answer_name: string | null; answer_comment: string | null; answered_at: string | null;
}
const rpc = supabase.rpc as unknown as (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>;
const eur = (n: number) => Number(n || 0).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });

export default function ClientStatement() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const [view, setView] = useState<View | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'notfound'>('loading');
  const [name, setName] = useState('');
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    void (async () => {
      const { data, error } = await rpc('statement_view', { p_token: token });
      if (error || !data) return setState('notfound');
      setView(data as View);
      setState('ready');
    })();
  }, [token]);

  const answer = async (decision: 'validated' | 'contested') => {
    setErr('');
    if (name.trim().length < 2) return setErr('Indiquez votre nom.');
    if (decision === 'contested' && comment.trim().length < 3) return setErr("Précisez l'écart constaté.");
    setBusy(true);
    const { data, error } = await rpc('statement_answer', { p_token: token, p_decision: decision, p_name: name.trim(), p_comment: comment.trim() || null });
    setBusy(false);
    const res = data as { ok?: boolean } | null;
    if (error || !res?.ok) return setErr(error?.message?.includes('déjà') ? 'Ce relevé a déjà reçu une réponse.' : "La réponse n'a pas pu être enregistrée. Réessayez.");
    setView((v) => (v ? { ...v, status: decision, answer_name: name.trim(), answer_comment: comment.trim() || null, answered_at: new Date().toISOString() } : v));
  };

  if (state === 'loading') return <div className="flex min-h-screen items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>;
  if (state === 'notfound' || !view) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-2 p-6 text-center">
        <AlertCircle className="h-8 w-8 text-muted-foreground" />
        <p className="font-medium">{t("Ce lien de relevé n'est pas valide.")}</p>
        <p className="text-sm text-muted-foreground">{t("Demandez un nouveau lien au transporteur.")}</p>
      </div>
    );
  }

  const period = new Date(`${view.period_start}T00:00`).toLocaleDateString(dateLocale(), { month: 'long', year: 'numeric' });
  return (
    <div className="mx-auto max-w-3xl space-y-6 p-4 sm:p-8">
      <header className="space-y-1">
        <p className="text-sm text-muted-foreground">{view.company}</p>
        <h1 className="text-2xl font-bold">{t("Relevé de prestations —")} {period}</h1>
        <p className="text-sm text-muted-foreground">{t("Pour")} {view.client}{t(". Merci de vérifier les tournées ci-dessous avant facturation.")}</p>
      </header>

      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left"><tr><th className="p-2">{t("Date")}</th><th className="p-2">{t("Prestation")}</th><th className="p-2 text-right">{t("Km")}</th><th className="p-2 text-right">{t("Montant HT")}</th></tr></thead>
          <tbody>
            {view.lines.map((l, i) => (
              <tr key={i} className="border-t">
                <td className="whitespace-nowrap p-2">{new Date(`${l.date}T00:00`).toLocaleDateString(dateLocale())}</td>
                <td className="p-2">{l.label.replace(/ — \d{2}\/\d{2}\/\d{4}$/, '')}</td>
                <td className="p-2 text-right">{l.km ?? '—'}</td>
                <td className="whitespace-nowrap p-2 text-right">{eur(l.price)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot><tr className="border-t font-semibold"><td className="p-2" colSpan={3}>{t("Total HT (")}{view.lines.length} prestation{view.lines.length > 1 ? 's' : ''})</td><td className="whitespace-nowrap p-2 text-right">{eur(view.total_ht)}</td></tr></tfoot>
        </table>
      </div>

      {view.status !== 'sent' ? (
        <div className={`flex items-start gap-3 rounded-lg border p-4 ${view.status === 'validated' ? 'border-emerald-500/40 bg-emerald-500/10' : 'border-destructive/40 bg-destructive/10'}`}>
          {view.status === 'validated' ? <CheckCircle2 className="h-5 w-5 text-emerald-600" /> : <XCircle className="h-5 w-5 text-destructive" />}
          <div className="text-sm">
            <p className="font-medium">{view.status === 'validated' ? t("Relevé validé") : t("Relevé contesté")}{view.answer_name ? ` par ${view.answer_name}` : ''}{view.answered_at ? ` le ${new Date(view.answered_at).toLocaleDateString(dateLocale())}` : ''}.</p>
            {view.answer_comment && <p className="mt-1 text-muted-foreground">« {view.answer_comment} »</p>}
            <p className="mt-1 text-muted-foreground">{t("Le transporteur a reçu votre réponse.")}</p>
          </div>
        </div>
      ) : (
        <div className="space-y-3 rounded-lg border p-4">
          <div className="space-y-1.5"><Label htmlFor="stmt-name">{t("Votre nom")}</Label><Input id="stmt-name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></div>
          <div className="space-y-1.5"><Label htmlFor="stmt-comment">{t("Commentaire (obligatoire pour contester)")}</Label><Textarea id="stmt-comment" value={comment} onChange={(e) => setComment(e.target.value)} rows={3} placeholder={t("Ex. : la tournée du 12 n'a pas eu lieu")} /></div>
          {err && <p className="text-sm text-destructive">{err}</p>}
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button className="gap-2" disabled={busy} onClick={() => void answer('validated')}><CheckCircle2 className="h-4 w-4" /> {t("Valider le relevé")}</Button>
            <Button variant="outline" className="gap-2" disabled={busy} onClick={() => void answer('contested')}><XCircle className="h-4 w-4" /> {t("Signaler un écart")}</Button>
          </div>
        </div>
      )}
      <p className="text-center text-xs text-muted-foreground">{t("Relevé transmis via OptiFlow")}</p>
    </div>
  );
}
