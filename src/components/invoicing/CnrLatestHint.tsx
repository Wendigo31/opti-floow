/**
 * Dernier indice CNR gazole publié + mise à jour automatique.
 * Fichier IDENTIQUE dans les 3 logiciels (src/components/invoicing/CnrLatestHint.tsx).
 */
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { useCnrIndex } from '@/hooks/useCnrIndex';
import { CNR_SERIES_LABELS, type CnrSeries } from '@/lib/cnrIndices';
import { t } from '@/lib/i18n';

export function CnrLatestHint({
  series = 'trm',
  current,
  auto,
  onUse,
  onAutoChange,
  onSeriesChange,
}: {
  series?: CnrSeries;
  current: number | null | undefined;
  auto: boolean;
  onUse: (value: number) => void;
  onAutoChange: (auto: boolean) => void;
  onSeriesChange?: (s: CnrSeries) => void;
}) {
  const { latest, isLoading } = useCnrIndex(series);
  const fmt = (n: number) => n.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const upToDate = latest != null && current != null && Math.abs(Number(current) - latest.value) < 0.005;

  return (
    <div className="space-y-2 rounded-md border bg-muted/30 p-3 text-sm" data-testid="cnr-latest">
      {onSeriesChange && (
        <div className="flex flex-wrap gap-2">
          {(Object.keys(CNR_SERIES_LABELS) as CnrSeries[]).map((s) => (
            <Button key={s} type="button" size="sm" variant={s === series ? 'default' : 'outline'} className="h-7 text-xs" onClick={() => onSeriesChange(s)}>
              {CNR_SERIES_LABELS[s]}
            </Button>
          ))}
        </div>
      )}
      {isLoading ? (
        <p className="text-xs text-muted-foreground">{t("Recherche du dernier indice publié…")}</p>
      ) : latest ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p>
            {t("Dernier indice publié par le CNR :")} <b>{fmt(latest.value)}</b> ({latest.label}){' '}
            <a href={latest.source} target="_blank" rel="noreferrer" className="text-xs underline text-muted-foreground">{t("source")}</a>
          </p>
          {upToDate ? (
            <span className="text-xs text-success">{t("Indice du mois à jour")}</span>
          ) : (
            <Button type="button" size="sm" variant="outline" className="h-7 text-xs" onClick={() => onUse(latest.value)}>
              Utiliser {fmt(latest.value)}
            </Button>
          )}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">{t("Dernier indice indisponible pour le moment : saisissez-le depuis cnr.fr.")}</p>
      )}
      <label className="flex items-center gap-2 text-xs">
        <Switch checked={auto} onCheckedChange={onAutoChange} aria-label={t("Mettre à jour l'indice du mois automatiquement")} />
        {t("Mettre à jour l'indice du mois automatiquement à chaque publication du CNR")}
      </label>
    </div>
  );
}

export default CnrLatestHint;
