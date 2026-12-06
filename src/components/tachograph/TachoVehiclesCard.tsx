/**
 * Relevés tachy › Véhicules : journées lues dans les fichiers de l'unité embarquée
 * (kilométrage, conducteurs dont la carte était insérée, conduite sans carte), et
 * archive des fichiers .ddd d'origine conservés 12 mois. Composant identique dans OptiFret et OptiFlow.
 */
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Archive, Download, Truck } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { hm } from '@/lib/tachograph';
import { listTachoFiles, loadVehicleMonth, tachoFileUrl } from '@/lib/tachoArchive';
import { t } from '@/lib/i18n';

const frDate = (d: string | null) => (d ? d.slice(0, 10).split('-').reverse().join('/') : '—');
const size = (n: number) => (n > 1_000_000 ? `${(n / 1_000_000).toFixed(1).replace('.', ',')} Mo` : `${Math.max(1, Math.round(n / 1000))} ko`);

export function TachoVehiclesCard({ licenseId, month }: { licenseId: string | null | undefined; month: string }) {
  const days = useQuery({ queryKey: ['tacho-vehicle-days', licenseId, month], enabled: !!licenseId, queryFn: () => loadVehicleMonth(licenseId!, month), retry: false });
  const files = useQuery({ queryKey: ['tacho-files', licenseId], enabled: !!licenseId, queryFn: () => listTachoFiles(licenseId!), retry: false });

  const vehicles = useMemo(() => {
    const m = new Map<string, { registration: string; days: number; km: number; noCard: number; drivers: Set<string>; noCardDays: string[] }>();
    for (const d of days.data ?? []) {
      const v = m.get(d.registration) ?? { registration: d.registration, days: 0, km: 0, noCard: 0, drivers: new Set<string>(), noCardDays: [] };
      v.days += 1;
      v.km += d.distance_km;
      v.noCard += d.driving_without_card_min;
      if (d.driving_without_card_min > 0) v.noCardDays.push(d.day);
      for (const s of d.sessions ?? []) if (s.slot === 0) v.drivers.add([s.firstNames, s.surname].filter(Boolean).join(' ') || s.cardNumber);
      m.set(d.registration, v);
    }
    return [...m.values()].sort((a, b) => a.registration.localeCompare(b.registration));
  }, [days.data]);

  const open = async (path: string) => {
    try { window.open(await tachoFileUrl(path), '_blank', 'noopener'); } catch (e) { toast.error((e as Error).message); }
  };

  const unavailable = days.error || files.error;
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base"><Truck className="h-4 w-4" /> {t("Véhicules (chronotachygraphes)")}</CardTitle>
          <CardDescription>{t("Fichiers de l'unité embarquée importés : kilométrage, conducteurs dont la carte était insérée, et conduite sans carte (infraction).")}</CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto p-0">
          {unavailable ? (
            <p className="p-4 text-sm text-muted-foreground">{t("Les relevés véhicule arrivent avec la prochaine mise à jour de la base.")}</p>
          ) : !vehicles.length ? (
            <p className="p-4 text-sm text-muted-foreground">{t("Aucun fichier véhicule ce mois-ci. Téléchargez la mémoire de chaque chronotachygraphe (au moins tous les 90 jours) et importez le fichier .ddd comme une carte.")}</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("Véhicule")}</TableHead>
                  <TableHead className="text-right">{t("Jours")}</TableHead>
                  <TableHead className="text-right">{t("Km")}</TableHead>
                  <TableHead>{t("Conducteurs")}</TableHead>
                  <TableHead>{t("Conduite sans carte")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {vehicles.map((v) => (
                  <TableRow key={v.registration}>
                    <TableCell className="font-medium">{v.registration}</TableCell>
                    <TableCell className="text-right">{v.days}</TableCell>
                    <TableCell className="text-right">{v.km.toLocaleString('fr-FR')}</TableCell>
                    <TableCell className="text-sm">{[...v.drivers].join(', ') || '—'}</TableCell>
                    <TableCell>
                      {v.noCard > 0 ? (
                        <span className="flex items-start gap-1.5 text-sm text-destructive">
                          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                          <span>{hm(v.noCard)} · {v.noCardDays.map(frDate).join(', ')}</span>
                        </span>
                      ) : <span className="text-sm text-muted-foreground">{t("Aucune")}</span>}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base"><Archive className="h-4 w-4" /> {t("Fichiers d'origine archivés")}</CardTitle>
          <CardDescription>{t("Chaque fichier importé est conservé tel quel, au moins 12 mois après sa dernière journée, comme l'exige la réglementation. Présentez-le en cas de contrôle.")}</CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto p-0">
          {unavailable ? null : !(files.data ?? []).length ? (
            <p className="p-4 text-sm text-muted-foreground">{t("Aucun fichier archivé pour le moment : les prochains imports seront conservés automatiquement.")}</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("Fichier")}</TableHead>
                  <TableHead>{t("Type")}</TableHead>
                  <TableHead>{t("Période")}</TableHead>
                  <TableHead>{t("Conservé jusqu'au")}</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {(files.data ?? []).slice(0, 100).map((f) => (
                  <TableRow key={f.id}>
                    <TableCell><p className="font-medium">{f.label || f.file_name}</p><p className="text-xs text-muted-foreground">{f.file_name} · {size(f.size)} {t("· importé le")} {frDate(f.uploaded_at)}</p></TableCell>
                    <TableCell><Badge variant="secondary">{f.kind === 'vehicle' ? t("Véhicule") : 'Carte'}</Badge></TableCell>
                    <TableCell className="whitespace-nowrap text-sm">{frDate(f.period_start)} → {frDate(f.period_end)}</TableCell>
                    <TableCell className="whitespace-nowrap text-sm">{frDate(f.keep_until)}</TableCell>
                    <TableCell className="text-right"><Button size="icon" variant="ghost" aria-label={t("Télécharger le fichier d'origine")} onClick={() => void open(f.path)}><Download className="h-4 w-4" /></Button></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default TachoVehiclesCard;
