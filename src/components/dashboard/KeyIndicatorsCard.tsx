/**
 * Bloc « Indicateurs clés » commun aux 3 logiciels.
 * Fichier IDENTIQUE dans OptiFret, OptiFlow et OptiXpress
 * (src/components/dashboard/KeyIndicatorsCard.tsx) : le modifier dans les 3.
 */
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { KeyIndicators } from '@/lib/keyIndicators';
import { t } from '@/lib/i18n';

const eur = (n: number, digits = 0) =>
  n.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR', minimumFractionDigits: digits, maximumFractionDigits: digits });
const pct = (n: number) => `${Math.round(n * 1000) / 10} %`.replace('.', ',');

interface Tile { label: string; value: string; hint: string; tone?: 'good' | 'bad' }

export function KeyIndicatorsCard({
  indicators,
  periodLabel,
  notTracked = [],
  loading = false,
  unitLabel = 'prestations',
}: {
  indicators: KeyIndicators;
  periodLabel: string;
  /** Indicateurs que ce logiciel ne mesure pas encore (affichés en note, sans chiffre). */
  notTracked?: string[];
  loading?: boolean;
  /** « affrètements », « tournées »… */
  unitLabel?: string;
}) {
  const k = indicators;
  const tiles: Tile[] = [];
  if (k.costPerKm != null) tiles.push({ label: t("Coût au km"), value: eur(k.costPerKm, 2), hint: k.revenuePerKm != null ? `Vendu ${eur(k.revenuePerKm, 2)} / km` : t("Coût de revient") });
  else if (k.revenuePerKm != null) tiles.push({ label: t("Prix au km"), value: eur(k.revenuePerKm, 2), hint: t("Coût au km : coûts à renseigner") });
  if (k.margin != null) tiles.push({ label: t("Marge"), value: eur(k.margin), hint: k.marginRate != null ? t("{0} du CA", pct(k.marginRate)) : '', tone: k.margin < 0 ? 'bad' : 'good' });
  if (k.emptyKmRate != null) tiles.push({ label: t("Km à vide"), value: pct(k.emptyKmRate), hint: t("Des kilomètres parcourus"), tone: k.emptyKmRate > 0.25 ? 'bad' : undefined });
  if (k.fillRate != null) tiles.push({ label: t("Remplissage"), value: pct(k.fillRate), hint: t("Moyen des véhicules") });
  if (k.deliveryRate != null) tiles.push({ label: t("Livrés au 1er passage"), value: pct(k.deliveryRate), hint: t("Sur {0} arrêt{1}", k.deliverySample, k.deliverySample > 1 ? 's' : ''), tone: k.deliveryRate < 0.95 ? 'bad' : 'good' });
  if (k.punctuality != null) tiles.push({ label: t("Ponctualité"), value: pct(k.punctuality), hint: t("Sur {0} livraison{1}", k.punctualitySample, k.punctualitySample > 1 ? 's' : ''), tone: k.punctuality < 0.9 ? 'bad' : 'good' });

  const clients = k.clients.slice(0, 6);
  const toneClass = (tt?: Tile['tone']) => (tt === 'bad' ? 'text-destructive' : tt === 'good' ? 'text-success' : '');

  return (
    <Card data-testid="key-indicators">
      <CardHeader className="pb-2">
        <CardTitle className="text-base">{t("Indicateurs clés —")} {periodLabel}</CardTitle>
        <p className="text-xs text-muted-foreground">
          {loading ? t("Calcul en cours…") : `${k.count} ${unitLabel} · CA ${eur(k.revenue)}`}
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        {!loading && k.count === 0 && (
          <p className="text-sm text-muted-foreground">{t("Aucune")} {unitLabel.replace(/s$/, '')} {t("ce mois-ci : les indicateurs apparaîtront avec les premières.")}</p>
        )}
        {tiles.length > 0 && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {tiles.map((tt) => (
              <div key={tt.label} className="rounded-lg border bg-muted/30 p-3">
                <p className="text-xs text-muted-foreground">{tt.label}</p>
                <p className={`text-lg font-semibold ${toneClass(tt.tone)}`}>{tt.value}</p>
                {tt.hint && <p className="text-[11px] text-muted-foreground">{tt.hint}</p>}
              </div>
            ))}
          </div>
        )}
        {clients.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-muted-foreground">
                  <th className="py-1 pr-3 font-medium">{t("Client")}</th>
                  <th className="py-1 pr-3 text-right font-medium">{unitLabel.charAt(0).toUpperCase() + unitLabel.slice(1)}</th>
                  <th className="py-1 pr-3 text-right font-medium">{t("CA")}</th>
                  <th className="py-1 pr-3 text-right font-medium">{t("Marge")}</th>
                  <th className="py-1 text-right font-medium">{t("Taux")}</th>
                </tr>
              </thead>
              <tbody>
                {clients.map((c) => (
                  <tr key={c.client} className="border-t">
                    <td className="py-1.5 pr-3">{c.client}</td>
                    <td className="py-1.5 pr-3 text-right">{c.count}</td>
                    <td className="py-1.5 pr-3 text-right">{eur(c.revenue)}</td>
                    <td className={`py-1.5 pr-3 text-right ${c.margin != null && c.margin < 0 ? 'text-destructive' : ''}`}>{c.margin != null ? eur(c.margin) : '—'}</td>
                    <td className={`py-1.5 text-right ${c.marginRate != null && c.marginRate < 0 ? 'text-destructive' : ''}`}>{c.marginRate != null ? pct(c.marginRate) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {k.clients.length > clients.length && (
              <p className="mt-1 text-[11px] text-muted-foreground">{t("Les")} {clients.length} {t("premiers clients par chiffre d'affaires, sur")} {k.clients.length}.</p>
            )}
          </div>
        )}
        {notTracked.length > 0 && (
          <p className="text-[11px] text-muted-foreground">{t("Pas encore mesuré ici :")} {notTracked.join(', ')}.</p>
        )}
      </CardContent>
    </Card>
  );
}

export default KeyIndicatorsCard;
