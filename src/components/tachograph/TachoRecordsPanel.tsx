import { useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ChevronLeft, ChevronRight, Download, FileUp, Gauge, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { checkRules, hm, parseDriverCard, type TachoAlert, type TachoCard } from '@/lib/tachograph';
import { computePrePayroll, type PrePayroll } from '@/lib/prePayroll';
import { CATEGORY_INFO, type DriverCategory } from '@/lib/driverContract';
import { driverKey, loadTachoMonth, matchDriver, rowToDay, saveTachoCard, type TachoRow } from '@/lib/tachoRecords';
import { isVehicleUnitFile, parseVehicleUnit, type VuDownload } from '@/lib/tachoVehicle';
import { archiveTachoFile, saveVehicleDays } from '@/lib/tachoArchive';
import { TachoVehiclesCard } from '@/components/tachograph/TachoVehiclesCard';
import { t, dateLocale } from '@/lib/i18n';

export interface TachoDriver { id: string; name: string; category: DriverCategory }

interface Pending { file: string; raw: File; card: TachoCard; driverId: string }
interface PendingVehicle { file: string; raw: File; vu: VuDownload }

const fr = (d: string) => d.split('-').reverse().join('/');
const n = (v: number) => v.toLocaleString('fr-FR', { maximumFractionDigits: 2 });
const monthLabel = (m: string) => new Date(`${m}-01T12:00:00`).toLocaleDateString(dateLocale(), { month: 'long', year: 'numeric' });
const addMonth = (m: string, k: number) => { const d = new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1 + k, 1)); return d.toISOString().slice(0, 7); };

interface DriverMonth { key: string; name: string; category: DriverCategory; linked: boolean; pre: PrePayroll; alerts: TachoAlert[]; km: number }

/**
 * RH › Relevés tachy : fichiers de carte conducteur importés et enregistrés, vus par mois
 * (synthèse pour la paie) et par jour (contrôle), avec les infractions au règlement 561/2006.
 * Import réservé à la Direction et aux RH ; Exploitation et Comptabilité consultent seulement.
 * Composant identique dans OptiFret et OptiFlow.
 */
export function TachoRecordsPanel({ licenseId, drivers, canEdit = false }: { licenseId: string | null | undefined; drivers: TachoDriver[]; canEdit?: boolean }) {
  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [selected, setSelected] = useState<string>('');
  const [pending, setPending] = useState<Pending[]>([]);
  const [pendingVu, setPendingVu] = useState<PendingVehicle[]>([]);
  const [saving, setSaving] = useState(false);

  const { data: rows = [], isLoading, error } = useQuery({
    queryKey: ['tacho-days', licenseId, month],
    enabled: !!licenseId,
    queryFn: () => loadTachoMonth(licenseId!, month),
  });

  const byId = useMemo(() => new Map(drivers.map((d) => [d.id, d])), [drivers]);

  const months: DriverMonth[] = useMemo(() => {
    const groups = new Map<string, TachoRow[]>();
    for (const r of rows) groups.set(driverKey(r), [...(groups.get(driverKey(r)) ?? []), r]);
    return [...groups.entries()].map(([key, list]) => {
      const d = list[0].driver_id ? byId.get(list[0].driver_id) : undefined;
      const days = list.map(rowToDay);
      const category = d?.category ?? 'courte_distance';
      const inMonth = days.filter((x) => x.date.startsWith(month));
      return {
        key,
        name: d?.name ?? list[0].driver_name ?? `Carte ${list[0].card_number}`,
        category,
        linked: !!d,
        pre: computePrePayroll(days, month, category),
        alerts: checkRules(inMonth),
        km: inMonth.reduce((s, x) => s + x.distanceKm, 0),
      };
    }).sort((a, b) => a.name.localeCompare(b.name));
  }, [rows, byId, month]);

  const current = months.find((m) => m.key === selected) ?? months[0];

  const onFiles = async (files: FileList | null) => {
    if (!files?.length || !canEdit) return;
    const next: Pending[] = [];
    const nextVu: PendingVehicle[] = [];
    for (const f of Array.from(files)) {
      try {
        const buf = await f.arrayBuffer();
        if (isVehicleUnitFile(buf)) {
          nextVu.push({ file: f.name, raw: f, vu: parseVehicleUnit(buf) });
          continue;
        }
        const card = parseDriverCard(buf);
        next.push({ file: f.name, raw: f, card, driverId: matchDriver(card, drivers)?.id ?? '' });
      } catch (e) {
        toast.error(`${f.name} : ${(e as Error).message}`);
      }
    }
    setPending((p) => [...p, ...next]);
    setPendingVu((p) => [...p, ...nextVu]);
  };

  const saveAll = async () => {
    if (!licenseId) return;
    setSaving(true);
    try {
      let total = 0;
      let archiveFailed = 0;
      // Fichier d'origine archivé 12 mois ; un échec d'archivage n'empêche pas l'enregistrement.
      const archive = async (f: File, kind: 'card' | 'vehicle', label: string | null, dates: string[]) => {
        try { await archiveTachoFile(licenseId, f, kind, { label, periodStart: dates[0] ?? null, periodEnd: dates[dates.length - 1] ?? null }); }
        catch { archiveFailed += 1; }
      };
      for (const p of pending) {
        const d = p.driverId ? byId.get(p.driverId) : undefined;
        total += await saveTachoCard(licenseId, p.card, d ? { id: d.id, name: d.name } : null, p.file);
        await archive(p.raw, 'card', [p.card.firstNames, p.card.surname].filter(Boolean).join(' ') || p.card.cardNumber, p.card.days.map((x) => x.date));
      }
      for (const p of pendingVu) {
        total += await saveVehicleDays(licenseId, p.vu, p.file);
        await archive(p.raw, 'vehicle', p.vu.registration || p.vu.vin, p.vu.days.map((x) => x.date));
      }
      toast.success(t("{0} journée(s) enregistrée(s)", total));
      if (archiveFailed) toast.warning(t("{0} fichier(s) non archivé(s) : gardez une copie de votre côté.", archiveFailed));
      setPending([]);
      setPendingVu([]);
      qc.invalidateQueries({ queryKey: ['tacho-days'] });
      qc.invalidateQueries({ queryKey: ['tacho-vehicle-days'] });
      qc.invalidateQueries({ queryKey: ['tacho-files'] });
    } catch (e) {
      toast.error(`Enregistrement impossible : ${(e as Error).message}`);
    } finally {
      setSaving(false);
    }
  };

  const exportCsv = () => {
    const head = ['Conducteur', 'Catégorie', 'Journées', 'Temps de service (h)', 'Conduite (h)', 'Équivalences +25 % (h)', 'Heures sup. +25 % (h)', 'Heures sup. +50 % (h)', 'Nuit (h)', 'Dimanche / férié (h)', 'Repas', 'Repas de nuit', 'Casse-croûte', 'Découchers estimés', 'Km', 'Infractions'];
    const lines = months.map((m) => [m.name, CATEGORY_INFO[m.category].label, m.pre.days.length, m.pre.serviceHours, m.pre.drivingHours, m.pre.equivalence25, m.pre.overtime25, m.pre.overtime50, m.pre.nightHours, m.pre.sundayHours, m.pre.meals, m.pre.nightMeals, m.pre.casseCroutes, m.pre.overnights, m.km, m.alerts.filter((a) => a.level === 'infraction').length]);
    const csv = [head, ...lines].map((l) => l.map((v) => (typeof v === 'number' ? String(v).replace('.', ',') : `"${String(v).replace(/^([=+\-@\t\r])/, "'$1").replace(/"/g, '""')}"`)).join(';')).join('\r\n');
    const url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `releves-tachy-${month}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold"><Gauge className="h-6 w-6 text-primary" /> {t("Relevés tachy")}</h1>
          <p className="text-sm text-muted-foreground">{t("Cartes conducteur et chronotachygraphes importés : synthèse du mois pour la paie, détail jour par jour, infractions au règlement 561/2006 et fichiers d'origine archivés.")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <input ref={input} type="file" accept=".ddd,.DDD,.c1b,.C1B,.tgd,.TGD,.esm,.ESM,.v1b,.V1B" multiple className="sr-only"
            onChange={(e) => { void onFiles(e.target.files); e.target.value = ''; }} />
          <Button variant="outline" className="gap-2" onClick={exportCsv} disabled={!months.length}><Download className="h-4 w-4" /> {t("Export CSV du mois")}</Button>
          {canEdit
            ? <Button className="gap-2" onClick={() => input.current?.click()}><FileUp className="h-4 w-4" /> {t("Importer des fichiers (.ddd)")}</Button>
            : <Badge variant="secondary" className="self-center">{t("Consultation seule — import par la Direction ou les RH")}</Badge>}
        </div>
      </div>

      {canEdit && (pending.length > 0 || pendingVu.length > 0) && (
        <Card className="border-primary/40">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">{[pending.length ? t("{0} carte(s)", pending.length) : '', pendingVu.length ? t("{0} fichier(s) véhicule", pendingVu.length) : ''].filter(Boolean).join(t(" et "))} {t("à enregistrer")}</CardTitle>
            <CardDescription>{t("Vérifiez le conducteur de chaque carte. Les journées déjà enregistrées sont mises à jour, pas dupliquées.")}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {pending.map((p, i) => (
              <div key={`${p.file}-${i}`} className="flex flex-wrap items-center gap-3 rounded border p-2 text-sm">
                <span className="min-w-48 font-medium">{[p.card.firstNames, p.card.surname].filter(Boolean).join(' ') || p.file}</span>
                <span className="text-muted-foreground">{p.card.days.length} {t("jour(s) · carte")} {p.card.cardNumber || '—'}</span>
                <Select value={p.driverId || 'none'} onValueChange={(v) => setPending((all) => all.map((x, j) => (j === i ? { ...x, driverId: v === 'none' ? '' : v } : x)))}>
                  <SelectTrigger className="h-8 w-56"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">{t("Conducteur non rattaché")}</SelectItem>
                    {drivers.map((d) => <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            ))}
            {pendingVu.map((p, i) => (
              <div key={`vu-${p.file}-${i}`} className="flex flex-wrap items-center gap-3 rounded border p-2 text-sm">
                <span className="min-w-48 font-medium">{t("Véhicule")} {p.vu.registration || p.vu.vin || p.file}</span>
                <span className="text-muted-foreground">{p.vu.days.length} {t("jour(s) · tachygraphe")} {p.vu.generation === 2 ? 'intelligent' : t("1re génération")}</span>
                {p.vu.days.some((d) => d.drivingWithoutCardMin > 0) && <Badge variant="destructive">{t("Conduite sans carte")}</Badge>}
              </div>
            ))}
            <p className="text-xs text-muted-foreground">{t("Les fichiers d'origine sont archivés 12 mois (obligation légale).")}</p>
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="outline" onClick={() => { setPending([]); setPendingVu([]); }}>{t("Annuler")}</Button>
              <Button onClick={saveAll} disabled={saving}>{saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} {t("Enregistrer")}</Button>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="flex items-center gap-2">
        <Button size="icon" variant="outline" onClick={() => setMonth(addMonth(month, -1))} aria-label={t("Mois précédent")}><ChevronLeft className="h-4 w-4" /></Button>
        <span className="min-w-40 text-center font-semibold capitalize">{monthLabel(month)}</span>
        <Button size="icon" variant="outline" onClick={() => setMonth(addMonth(month, 1))} aria-label={t("Mois suivant")}><ChevronRight className="h-4 w-4" /></Button>
      </div>

      {error ? (
        <p className="text-sm text-destructive">{t("Relevés indisponibles (mise à jour de la base nécessaire).")}</p>
      ) : isLoading ? (
        <p className="flex items-center gap-2 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> {t("Chargement…")}</p>
      ) : months.length === 0 ? (
        <Card><CardContent className="p-8 text-center text-muted-foreground">{t("Aucun relevé ce mois-ci. Téléchargez les cartes de vos conducteurs (lecteur de carte, au moins tous les 28 jours) et importez les fichiers .ddd.")}</CardContent></Card>
      ) : (
        <Tabs defaultValue="month">
          <TabsList>
            <TabsTrigger value="month">{t("Mensuel")}</TabsTrigger>
            <TabsTrigger value="day">{t("Journalier")}</TabsTrigger>
            <TabsTrigger value="alerts">Infractions ({months.reduce((s, m) => s + m.alerts.filter((a) => a.level === 'infraction').length, 0)})</TabsTrigger>
          </TabsList>

          <TabsContent value="month">
            <Card>
              <CardContent className="overflow-x-auto p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("Conducteur")}</TableHead>
                      <TableHead className="text-right">{t("Jours")}</TableHead>
                      <TableHead className="text-right">{t("Service")}</TableHead>
                      <TableHead className="text-right">{t("Conduite")}</TableHead>
                      <TableHead className="text-right">{t("Équiv. 25 %")}</TableHead>
                      <TableHead className="text-right">{t("Sup. 25 %")}</TableHead>
                      <TableHead className="text-right">{t("Sup. 50 %")}</TableHead>
                      <TableHead className="text-right">{t("Nuit")}</TableHead>
                      <TableHead className="text-right">{t("Dim./férié")}</TableHead>
                      <TableHead className="text-right">{t("Repas")}</TableHead>
                      <TableHead className="text-right">{t("Casse-croûte")}</TableHead>
                      <TableHead className="text-right">{t("Découchers")}</TableHead>
                      <TableHead className="text-right">{t("Km")}</TableHead>
                      <TableHead className="text-right">{t("Infractions")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {months.map((m) => {
                      const inf = m.alerts.filter((a) => a.level === 'infraction').length;
                      return (
                        <TableRow key={m.key} className="cursor-pointer" onClick={() => setSelected(m.key)}>
                          <TableCell>
                            <p className="font-medium">{m.name}</p>
                            <p className="text-xs text-muted-foreground">{CATEGORY_INFO[m.category].label}{!m.linked && t(" · carte non rattachée")}</p>
                          </TableCell>
                          <TableCell className="text-right">{m.pre.days.length}</TableCell>
                          <TableCell className="text-right font-medium">{n(m.pre.serviceHours)} h</TableCell>
                          <TableCell className="text-right">{n(m.pre.drivingHours)} h</TableCell>
                          <TableCell className="text-right">{n(m.pre.equivalence25)}</TableCell>
                          <TableCell className="text-right">{n(m.pre.overtime25)}</TableCell>
                          <TableCell className="text-right">{n(m.pre.overtime50)}</TableCell>
                          <TableCell className="text-right">{n(m.pre.nightHours)}</TableCell>
                          <TableCell className="text-right">{n(m.pre.sundayHours)}</TableCell>
                          <TableCell className="text-right">{m.pre.meals + m.pre.nightMeals}</TableCell>
                          <TableCell className="text-right">{m.pre.casseCroutes}</TableCell>
                          <TableCell className="text-right">{m.category === 'longue_distance' ? m.pre.overnights : '—'}</TableCell>
                          <TableCell className="text-right">{m.km.toLocaleString('fr-FR')}</TableCell>
                          <TableCell className="text-right">{inf ? <Badge variant="destructive">{inf}</Badge> : <span className="text-muted-foreground">0</span>}</TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
            <p className="mt-2 text-xs text-muted-foreground">{t("Décompte mensuel selon la convention collective : équivalences jusqu'à 186,33 h (grand routier) ou 169 h (courte distance), puis heures sup. La pré-paie de chaque bulletin reprend ces chiffres (Fiches de paie › Préparer). Cliquez sur une ligne pour voir le détail du conducteur.")}</p>
          </TabsContent>

          <TabsContent value="day" className="space-y-3">
            <Select value={current?.key} onValueChange={setSelected}>
              <SelectTrigger className="w-72"><SelectValue /></SelectTrigger>
              <SelectContent>{months.map((m) => <SelectItem key={m.key} value={m.key}>{m.name}</SelectItem>)}</SelectContent>
            </Select>
            {current && (
              <Card>
                <CardContent className="overflow-x-auto p-0">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t("Jour")}</TableHead>
                        <TableHead>{t("Prise / fin")}</TableHead>
                        <TableHead className="text-right">{t("Conduite")}</TableHead>
                        <TableHead className="text-right">{t("Travail")}</TableHead>
                        <TableHead className="text-right">{t("Dispo.")}</TableHead>
                        <TableHead className="text-right">{t("Service")}</TableHead>
                        <TableHead className="text-right">{t("Nuit")}</TableHead>
                        <TableHead>{t("Frais")}</TableHead>
                        <TableHead>{t("Contrôle")}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {current.pre.days.map((d) => {
                        const al = current.alerts.filter((a) => a.date === d.date);
                        return (
                          <TableRow key={`${d.date}-${d.start}`}>
                            <TableCell className="whitespace-nowrap">{new Date(`${d.date}T12:00:00`).toLocaleDateString(dateLocale(), { weekday: 'short', day: '2-digit', month: '2-digit' })}</TableCell>
                            <TableCell className="whitespace-nowrap">{d.start} – {d.end}</TableCell>
                            <TableCell className="text-right">{hm(d.drivingMin)}</TableCell>
                            <TableCell className="text-right">{hm(d.workMin)}</TableCell>
                            <TableCell className="text-right">{hm(d.availabilityMin)}</TableCell>
                            <TableCell className="text-right font-medium">{hm(d.serviceMin)}</TableCell>
                            <TableCell className="text-right">{d.nightMin ? hm(d.nightMin) : '—'}</TableCell>
                            <TableCell className="text-xs">{[d.meals ? t("{0} repas", d.meals) : '', d.nightMeal ? t("repas de nuit") : '', d.casseCroute ? t("casse-croûte") : '', current.category === 'longue_distance' && d.shortRestAfter ? t("découcher ?") : ''].filter(Boolean).join(' · ') || '—'}</TableCell>
                            <TableCell className="text-xs">
                              {al.length === 0 ? <span className="text-muted-foreground">{t("OK")}</span> : al.map((a, i) => (
                                <p key={i} className={a.level === 'infraction' ? 'text-destructive' : 'text-warning'}>{a.message}</p>
                              ))}
                              {d.serviceMin > 12 * 60 && <p className="text-destructive">{t("Plus de 12 h de service")}</p>}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            )}
          </TabsContent>

          <TabsContent value="alerts">
            <Card>
              <CardContent className="space-y-2 p-4">
                {months.every((m) => m.alerts.length === 0) ? (
                  <p className="text-sm text-muted-foreground">{t("Aucune infraction détectée ce mois-ci.")}</p>
                ) : months.flatMap((m) => m.alerts.map((a, i) => (
                  <div key={`${m.key}-${i}`} className="flex items-start gap-2 text-sm">
                    <AlertTriangle className={`mt-0.5 h-4 w-4 shrink-0 ${a.level === 'infraction' ? 'text-destructive' : 'text-warning'}`} />
                    <span><b>{m.name}</b> · {fr(a.date)} — {a.message}</span>
                  </div>
                )))}
                <p className="pt-2 text-xs text-muted-foreground">{t("Contrôles du règlement (CE) 561/2006 : conduite journalière, continue, hebdomadaire et sur deux semaines, repos journalier. À vérifier sur le relevé officiel avant toute sanction.")}</p>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      )}

      <TachoVehiclesCard licenseId={licenseId} month={month} />
    </div>
  );
}
