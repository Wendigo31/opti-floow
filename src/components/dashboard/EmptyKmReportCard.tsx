/**
 * « Km à vide » : détail par conducteur et véhicule du mois choisi, avec export pour
 * Excel. Mesuré d'après le compteur que le conducteur relève dans son appli.
 * Fichier IDENTIQUE dans OptiFret, OptiFlow et OptiXpress (src/components/dashboard/EmptyKmReportCard.tsx).
 */
import { Download, Gauge } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { emptyKmCsv, summarizeEmptyKm, type EmptyKmEntry } from '@/lib/emptyKm';
import { t } from '@/lib/i18n';

const km = (n: number) => `${n.toLocaleString('fr-FR')} km`;
const pct = (r: number | null) => (r == null ? '—' : `${Math.round(r * 100)} %`);

export function EmptyKmReportCard({ entries, periodLabel, loading, howTo }: {
  entries: EmptyKmEntry[];
  periodLabel: string;
  loading?: boolean;
  /** Où le conducteur relève son compteur, pour l'aide quand rien n'est mesuré. */
  howTo: string;
}) {
  const { lines, total } = summarizeEmptyKm(entries);
  const download = () => {
    const blob = new Blob([emptyKmCsv(entries, periodLabel)], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `km-a-vide-${periodLabel.replace(/\s+/g, '-').toLowerCase()}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
        <div className="space-y-1">
          <CardTitle className="flex items-center gap-2 text-base"><Gauge className="h-4 w-4 text-primary" /> {t("Km à vide —")} {periodLabel}</CardTitle>
          <CardDescription>{t("Kilomètres roulés sans marchandise, par conducteur et véhicule.")}</CardDescription>
        </div>
        <Button variant="outline" size="sm" className="gap-1.5" disabled={!lines.length} onClick={download}>
          <Download className="h-4 w-4" /> {t("Exporter")}
        </Button>
      </CardHeader>
      <CardContent>
        {loading ? (
          <p className="text-sm text-muted-foreground">{t("Calcul en cours…")}</p>
        ) : !lines.length ? (
          <p className="text-sm text-muted-foreground">{t("Rien de mesuré sur cette période.")} {howTo}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-muted-foreground">
                <tr><th className="py-1.5 pr-2 font-medium">{t("Conducteur")}</th><th className="py-1.5 pr-2 font-medium">{t("Véhicule")}</th><th className="py-1.5 pr-2 text-right font-medium">{t("En charge")}</th><th className="py-1.5 pr-2 text-right font-medium">{t("À vide")}</th><th className="py-1.5 text-right font-medium">{t("Part")}</th></tr>
              </thead>
              <tbody>
                {lines.map((l) => (
                  <tr key={`${l.driver}|${l.vehicle}`} className="border-t">
                    <td className="py-1.5 pr-2">{l.driver}</td>
                    <td className="py-1.5 pr-2 text-muted-foreground">{l.vehicle}</td>
                    <td className="whitespace-nowrap py-1.5 pr-2 text-right">{km(l.loadedKm)}</td>
                    <td className="whitespace-nowrap py-1.5 pr-2 text-right font-medium">{km(l.emptyKm)}</td>
                    <td className={`py-1.5 text-right ${l.emptyRate != null && l.emptyRate > 0.2 ? 'text-destructive' : ''}`}>{pct(l.emptyRate)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t font-semibold">
                  <td className="py-1.5 pr-2" colSpan={2}>{t("Total")}</td>
                  <td className="whitespace-nowrap py-1.5 pr-2 text-right">{km(total.loadedKm)}</td>
                  <td className="whitespace-nowrap py-1.5 pr-2 text-right">{km(total.emptyKm)}</td>
                  <td className="py-1.5 text-right">{pct(total.emptyRate)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default EmptyKmReportCard;
