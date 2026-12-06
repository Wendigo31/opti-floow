import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Loader2, Lock, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { supabase } from '@/integrations/supabase/client';
import { LOCK_TEXT, type LockReason } from '@/config/appNavigation';
import { t } from '@/lib/i18n';

const rpc = (fn: string, args: Record<string, unknown>) =>
  (supabase.rpc as unknown as (f: string, a: Record<string, unknown>) => Promise<{ error: { message: string } | null }>)(fn, args);

/**
 * Écran affiché à la place d'un onglet fermé (lien direct, favori…) : dit
 * pourquoi, et propose de demander l'activation quand c'est OptiGroup qui
 * décide (forfait / fonction). Même écran dans les 3 logiciels.
 */
export function LockedPage({ reason, label, path }: { reason: LockReason; label?: string; path: string }) {
  const text = LOCK_TEXT[reason];
  const canAsk = reason === 'company' || reason === 'feature';
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [state, setState] = useState<'idle' | 'busy' | 'sent'>('idle');
  const [error, setError] = useState<string | null>(null);

  const send = async () => {
    setState('busy');
    setError(null);
    const { error: e } = await rpc('create_access_request', {
      p_requested_features: [`page:${path}`],
      p_message: message.trim() || null,
    });
    if (e) {
      setError(e.message);
      setState('idle');
    } else setState('sent');
  };

  return (
    <div className="flex min-h-[60vh] items-center justify-center p-4">
      <div className="w-full max-w-md space-y-4 rounded-2xl border bg-card p-6 text-center shadow-sm">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-500/10">
          <Lock className="h-6 w-6 text-amber-500" />
        </div>
        <div>
          {label && <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>}
          <h1 className="mt-1 text-lg font-semibold">{text.title}</h1>
          <p className="mt-2 text-sm text-muted-foreground">{text.detail}</p>
        </div>

        {canAsk && state === 'sent' && (
          <p className="flex items-center justify-center gap-2 text-sm text-emerald-600 dark:text-emerald-400">
            <Check className="h-4 w-4" /> {t("Demande envoyée. La réponse apparaîtra dans Paramètres.")}
          </p>
        )}
        {canAsk && state !== 'sent' && open && (
          <div className="space-y-2 text-left">
            <Textarea
              rows={2}
              placeholder={t("Pourquoi en avez-vous besoin ? (facultatif)")}
              value={message}
              maxLength={1000}
              onChange={(e) => setMessage(e.target.value)}
            />
            {error && <p className="text-xs text-destructive">{error}</p>}
          </div>
        )}

        <div className="flex flex-col-reverse justify-center gap-2 sm:flex-row">
          <Button asChild variant="outline">
            <Link to="/">{t("Retour à l'accueil")}</Link>
          </Button>
          {canAsk && state !== 'sent' && (
            <Button onClick={() => (open ? void send() : setOpen(true))} disabled={state === 'busy'}>
              {state === 'busy' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
              {open ? t("Envoyer la demande") : "Demander l'activation"}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
