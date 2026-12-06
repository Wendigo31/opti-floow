import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Circle, Rocket, X } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { t } from '@/lib/i18n';

/**
 * « Pour démarrer » : premières étapes d'une société vide, cochées toutes seules.
 * Même composant dans OptiFret, OptiFlow et OptiXpress. Léger pour le serveur : un
 * simple comptage par étape, et plus aucune requête une fois tout fait ou masqué.
 */
export interface StartStep {
  key: string;
  label: string;
  /** Table comptée (lignes de la société). */
  table: string;
  to: string;
  cta: string;
}

const doneKey = (id: string) => `opti-start-done:${id}`;
const hiddenKey = (id: string) => `opti-start-hidden:${id}`;
const read = (k: string) => {
  try { return localStorage.getItem(k); } catch { return null; }
};
const write = (k: string, v: string) => {
  try { localStorage.setItem(k, v); } catch { /* navigation privée */ }
};

export function GettingStarted({ licenseId, steps }: { licenseId: string | null | undefined; steps: StartStep[] }) {
  const [done, setDone] = useState<Record<string, boolean> | null>(null);
  const [hidden, setHidden] = useState(() => !licenseId || !!read(hiddenKey(licenseId)) || !!read(doneKey(licenseId)));

  useEffect(() => {
    if (!licenseId || hidden || steps.length === 0) return;
    let cancelled = false;
    const client = supabase as unknown as {
      from: (tt: string) => { select: (c: string, o: { count: 'exact'; head: true }) => { eq: (c: string, v: string) => PromiseLike<{ count: number | null; error: unknown }> } };
    };
    void Promise.all(
      steps.map(async (s) => {
        const { count, error } = await client.from(s.table).select('id', { count: 'exact', head: true }).eq('license_id', licenseId);
        return [s.key, !error && (count ?? 0) > 0] as const;
      }),
    ).then((rows) => {
      if (cancelled) return;
      const map = Object.fromEntries(rows);
      setDone(map);
      if (rows.every(([, ok]) => ok)) {
        write(doneKey(licenseId), '1');
        setHidden(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [licenseId, hidden, steps]);

  if (hidden || !done || !licenseId) return null;
  const count = steps.filter((s) => done[s.key]).length;

  return (
    <section aria-label={t("Pour démarrer")} className="w-full max-w-xl rounded-2xl border bg-card p-4 text-left shadow-sm sm:p-5">
      <div className="mb-3 flex items-start gap-3">
        <Rocket className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold">{t("Pour démarrer")}</h2>
          <p className="text-xs text-muted-foreground">{count} / {steps.length} {t("étapes faites — tout le logiciel se remplit à partir de là.")}</p>
        </div>
        <button
          type="button"
          onClick={() => { write(hiddenKey(licenseId), '1'); setHidden(true); }}
          aria-label={t("Masquer « Pour démarrer »")}
          title={t("Masquer")}
          className="rounded-md p-1 text-muted-foreground hover:bg-muted"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${(count / steps.length) * 100}%` }} />
      </div>
      <ol className="space-y-1.5">
        {steps.map((s) => (
          <li key={s.key} className="flex items-center gap-2 text-sm">
            {done[s.key] ? <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" /> : <Circle className="h-4 w-4 shrink-0 text-muted-foreground" />}
            <span className={`min-w-0 flex-1 ${done[s.key] ? 'text-muted-foreground line-through' : ''}`}>{s.label}</span>
            {!done[s.key] && (
              <Link to={s.to} className="shrink-0 rounded-md bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary hover:bg-primary/20">
                {s.cta}
              </Link>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
