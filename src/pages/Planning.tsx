import { clientLabel } from '@/lib/clientLabel';
import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { ChevronLeft, ChevronRight, Plus, Calendar as CalendarIcon, Upload, Search, X, Filter, AlertCircle, Radio, Sparkles } from 'lucide-react';
import { format, startOfWeek, addDays, addWeeks, subWeeks, isSameDay } from 'date-fns';
import { DowntimeAlert } from '@/components/downtimes/DowntimeAlert';
import { useVehicleDowntimes } from '@/hooks/useVehicleDowntimes';
import { downtimesFor, reasonLabel } from '@/lib/downtimes';
import { usePlanning, type PlanningFilters as PlanningServerFilters } from '@/hooks/usePlanning';
import { useCloudVehicles } from '@/hooks/useCloudVehicles';
import { useCloudDrivers } from '@/hooks/useCloudDrivers';
import { useClients } from '@/hooks/useClients';
import { AddTourDialog } from '@/components/planning/AddTourDialog';
import { ImportPlanningDialog } from '@/components/planning/ImportPlanningDialog';
import { LiveDriversDialog } from '@/components/gps/LiveDriversDialog';
import { PurchaseOrderImportDialog, orderNotes, placeAddress, type PurchaseOrder } from '@/components/orders/PurchaseOrderImportDialog';
import type { TourInput } from '@/types/planning';
import { PlanningFilters } from '@/components/planning/PlanningFilters';
import { PlanningRowDetailPanel } from '@/components/planning/PlanningRowDetailPanel';
import type { PlanningEntry, PlanningEntryInput } from '@/types/planning';
// ScrollArea removed — using native virtualized scroll
import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';
import { useLicenseContext, getLicenseId } from '@/context/LicenseContext';
import { cn } from '@/lib/utils';
import { usePlanningImport } from '@/context/PlanningImportContext';
import { UncreatedDriversBanner } from '@/components/planning/UncreatedDriversBanner';
import { PlanningDayCellEditor } from '@/components/planning/PlanningDayCellEditor';
import type { Driver } from '@/types';
import { t, dateLocale } from '@/lib/i18n';
import { dfLocale } from '@/lib/dateFnsLocale';

const DAY_COLUMNS = [
  { label: t("Lundi"), idx: 0 },
  { label: t("Mardi"), idx: 1 },
  { label: t("Mercredi"), idx: 2 },
  { label: t("Jeudi"), idx: 3 },
  { label: t("Vendredi"), idx: 4 },
  { label: t("Samedi"), idx: 5 },
  { label: t("Dim. soir"), idx: 6 },
];

const ROW_HEIGHT = 56; // px per row
const OVERSCAN = 10; // extra rows rendered above/below

/** Compound key for grouping entries into traction rows */
function tractionKey(e: PlanningEntry): string {
  return `${e.tour_name || ''}|||${e.mission_order || ''}`;
}

interface TractionGroup {
  tourName: string;
  missionOrder: string | null;
  sectorManager: string | null;
  clientId: string | null;
  driverId: string | null;
  entries: PlanningEntry[];
}

interface VirtualizedGridProps {
  filteredGroups: TractionGroup[];
  weekDays: Date[];
  getDriverDisplay: (id: string | null) => { name: string; type: string } | null;
  getClientName: (id: string | null) => string | null;
  getGroupEntryForDay: (group: TractionGroup, date: Date) => PlanningEntry | undefined;
  handleRowClick: (group: TractionGroup) => void;
  drivers: Driver[];
  onSetDay: (group: TractionGroup, date: Date, driverId: string | null, note: string | null) => Promise<boolean>;
  onRemoveDay: (entry: PlanningEntry) => Promise<boolean>;
  /** Immobilisation du véhicule ce jour-là (Gestion de parc), sinon null. */
  vehicleDownOn?: (vehicleId: string | null | undefined, day: Date) => string | null;
}

function VirtualizedGrid({ filteredGroups, weekDays, getDriverDisplay, getClientName, getGroupEntryForDay, handleRowClick, drivers, onSetDay, onRemoveDay, vehicleDownOn }: VirtualizedGridProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [containerHeight, setContainerHeight] = useState(600);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(entries => {
      if (entries[0]) setContainerHeight(entries[0].contentRect.height);
    });
    ro.observe(el);
    setContainerHeight(el.clientHeight);
    return () => ro.disconnect();
  }, []);

  const handleScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
    setScrollTop(e.currentTarget.scrollTop);
  }, []);

  const totalHeight = filteredGroups.length * ROW_HEIGHT;
  const startIdx = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN);
  const endIdx = Math.min(filteredGroups.length, Math.ceil((scrollTop + containerHeight) / ROW_HEIGHT) + OVERSCAN);
  const visibleGroups = filteredGroups.slice(startIdx, endIdx);

  return (
    <div ref={containerRef} className="h-full overflow-auto" onScroll={handleScroll}>
      <div className="min-w-[1200px]">
        {/* Header row */}
        <div className="grid grid-cols-[140px_140px_160px_140px_repeat(7,1fr)] border-b bg-muted/50 sticky top-0 z-10">
          <div className="p-2.5 font-medium text-xs border-r">{t("Resp. secteur")}</div>
          <div className="p-2.5 font-medium text-xs border-r">{t("Client")}</div>
          <div className="p-2.5 font-medium text-xs border-r">{t("Ligne")}</div>
          <div className="p-2.5 font-medium text-xs border-r">{t("Titulaire")}</div>
          {DAY_COLUMNS.map((col, i) => {
            const day = weekDays[col.idx];
            const isToday = day ? isSameDay(day, new Date()) : false;
            return (
              <div
                key={i}
                className={cn("p-2 text-center border-r last:border-r-0", isToday && "bg-primary/10")}
              >
                <div className="font-medium text-xs">{col.label}</div>
                {day && (
                  <div className={cn("text-[10px]", isToday ? "text-primary font-bold" : "text-muted-foreground")}>
                    {format(day, 'd MMM', { locale: dfLocale() })}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Virtual spacer + visible rows */}
        <div style={{ height: totalHeight, position: 'relative' }}>
          <div style={{ position: 'absolute', top: startIdx * ROW_HEIGHT, left: 0, right: 0 }}>
            {visibleGroups.map((group, vi) => {
              const gi = startIdx + vi;
              const driverInfo = getDriverDisplay(group.driverId);
              const clientName = getClientName(group.clientId);

              return (
                <div
                  key={gi}
                  className={cn(
                    "group grid grid-cols-[140px_140px_160px_140px_repeat(7,1fr)] border-b last:border-b-0 cursor-pointer hover:bg-accent/40 transition-colors",
                    gi % 2 === 1 && "bg-muted/30"
                  )}
                  style={{ height: ROW_HEIGHT }}
                  onClick={() => handleRowClick(group)}
                >
                  {/* Resp. secteur */}
                  <div className="p-2 border-r flex items-center">
                    <span className="text-xs truncate">{group.sectorManager || <span className="text-muted-foreground">-</span>}</span>
                  </div>

                  {/* Client */}
                  <div className="p-2 border-r flex items-center">
                    <span className="text-xs truncate">{clientName || <span className="text-muted-foreground">-</span>}</span>
                  </div>

                  {/* Ligne */}
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <div className="p-2 border-r flex items-center bg-muted/20">
                        <span className="text-xs font-medium truncate">🚚 {group.tourName}</span>
                      </div>
                    </TooltipTrigger>
                    {group.missionOrder && (
                      <TooltipContent side="right" className="max-w-md text-xs whitespace-pre-line max-h-60 overflow-y-auto">
                        <p className="font-semibold mb-1">{t("Ordre de mission")}</p>
                        {group.missionOrder}
                      </TooltipContent>
                    )}
                  </Tooltip>

                  {/* Titulaire */}
                  <div className="p-2 border-r flex items-center">
                    {driverInfo ? (
                      <div className="text-xs truncate">
                        <span>👤 {driverInfo.name}</span>
                        {driverInfo.type && (
                          <Badge variant="outline" className="ml-1 text-[9px] px-1 py-0">{driverInfo.type}</Badge>
                        )}
                      </div>
                    ) : (
                      <span className="text-xs text-muted-foreground">-</span>
                    )}
                  </div>

                  {/* Day cells */}
                  {DAY_COLUMNS.map((col) => {
                    const day = weekDays[col.idx];
                    const dayEntry = day ? getGroupEntryForDay(group, day) : undefined;
                    const isToday = day ? isSameDay(day, new Date()) : false;

                    let cellContent: string | null = null;
                    let cellDriverType: string | null = null;

                    if (dayEntry) {
                      if (dayEntry.notes) {
                        cellContent = dayEntry.notes;
                      } else if (dayEntry.driver_id) {
                        const di = getDriverDisplay(dayEntry.driver_id);
                        if (di) {
                          cellContent = di.name;
                          cellDriverType = di.type;
                        }
                      }
                    }

                    const contractBg = cellDriverType === 'joker'
                      ? 'bg-emerald-100 dark:bg-emerald-900/40'
                      : cellDriverType === 'interim'
                      ? 'bg-amber-100 dark:bg-amber-900/40'
                      : cellDriverType === 'cdd'
                      ? 'bg-purple-100 dark:bg-purple-900/40'
                      : cellDriverType === 'autre'
                      ? 'bg-gray-100 dark:bg-gray-900/40'
                      : '';

                    const down = day && dayEntry ? vehicleDownOn?.(dayEntry.vehicle_id, day) ?? null : null;
                    const cellClass = cn(
                      "p-1.5 border-r last:border-r-0 flex items-center justify-center w-full h-full hover:ring-2 hover:ring-inset hover:ring-primary/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary",
                      isToday && "bg-primary/5",
                      contractBg,
                      down && "ring-2 ring-inset ring-red-500/70",
                      dayEntry && !dayEntry.driver_id && !dayEntry.notes && "bg-destructive/10"
                    );
                    if (!day) return <div key={col.idx} className={cellClass} />;
                    return (
                      <PlanningDayCellEditor
                        key={col.idx}
                        date={day}
                        lineName={group.tourName}
                        entry={dayEntry}
                        defaultDriverId={group.driverId}
                        drivers={drivers}
                        onSave={(driverId, note) => onSetDay(group, day, driverId, note)}
                        onRemove={dayEntry ? () => onRemoveDay(dayEntry) : null}
                        className={cellClass}
                      >
                        {cellContent ? (
                          <div className="text-[11px] text-center leading-tight">
                            {down && <span className="block text-[9px] font-semibold text-red-600" title={down}>{t("Véhicule immobilisé")}</span>}
                            <span className="font-medium">{cellContent}</span>
                            {cellDriverType && (
                              <Badge variant="outline" className={cn(
                                "block mt-0.5 text-[8px] px-1 py-0 mx-auto w-fit",
                                cellDriverType === 'joker' && 'bg-emerald-500/10 text-emerald-700 border-emerald-500/30',
                                cellDriverType === 'interim' && 'bg-amber-500/10 text-amber-700 border-amber-500/30',
                                cellDriverType === 'cdd' && 'bg-purple-500/10 text-purple-700 border-purple-500/30',
                                cellDriverType === 'autre' && 'bg-gray-500/10 text-gray-700 border-gray-500/30',
                                cellDriverType === 'cdi' && 'bg-blue-500/10 text-blue-700 border-blue-500/30'
                              )}>
                                {cellDriverType === 'joker' ? 'Joker' : cellDriverType === 'interim' ? t("Intérim") : cellDriverType === 'cdd' ? 'CDD' : cellDriverType === 'autre' ? 'Autre' : cellDriverType === 'cdi' ? 'CDI' : cellDriverType}
                              </Badge>
                            )}
                          </div>
                        ) : dayEntry ? (
                          <span className="text-[10px] font-medium text-destructive">{t("Sans conducteur")}</span>
                        ) : (
                          <span className="text-[10px] text-muted-foreground/0 group-hover:text-muted-foreground">+</span>
                        )}
                      </PlanningDayCellEditor>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}


const normName = (s: string | null | undefined) => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export default function Planning() {
  const [liveOpen, setLiveOpen] = useState(false);
  const [orderOpen, setOrderOpen] = useState(false);
  const [tourPrefill, setTourPrefill] = useState<Partial<TourInput> | null>(null);
  const { licenseId } = useLicenseContext();
  const navigate = useNavigate();
  const { progress: importProgress } = usePlanningImport();
  const [currentWeekStart, setCurrentWeekStart] = useState(() =>
    startOfWeek(new Date(), { weekStartsOn: 1 })
  );
  const [isTourDialogOpen, setIsTourDialogOpen] = useState(false);
  const [isImportDialogOpen, setIsImportDialogOpen] = useState(false);
  // Devient vrai dès le premier chargement automatique (voir l'effet ci-dessous) : la page
  // affiche toutes les lignes par défaut, ce booléen ne gate plus l'affichage, il sert juste
  // à savoir qu'un premier jeu de données a déjà été demandé (banner, compteur de lignes).
  const [hasSearched, setHasSearched] = useState(false);

  // Detail panel
  const [selectedGroup, setSelectedGroup] = useState<TractionGroup | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);

  // Filters
  const [filterSector, setFilterSector] = useState<string | null>(null);
  const [filterClient, setFilterClient] = useState<string | null>(null);
  const [filterDay, setFilterDay] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const { entries, loading, fetchEntries, createEntry, updateEntry, deleteEntry, createTour, importExcelPlanningWeek, deleteTourInWeek } = usePlanning();
  const { vehicles, fetchVehicles } = useCloudVehicles();
  const { cdiDrivers, cddDrivers, interimDrivers, fetchDrivers, createDriver } = useCloudDrivers();
  const { clients } = useClients();

  const allDrivers = useMemo(() => [...cdiDrivers, ...cddDrivers, ...interimDrivers], [cdiDrivers, cddDrivers, interimDrivers]);

  const autoCreateClient = useCallback(async (name: string): Promise<string | null> => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        // Try refreshing the session first
        const { data: refreshData } = await supabase.auth.refreshSession();
        if (!refreshData.user) {
          console.warn('[autoCreateClient] No user after refresh');
          return null;
        }
      }
      const currentUser = user || (await supabase.auth.getUser()).data.user;
      if (!currentUser) return null;
      
      const lid = licenseId || await getLicenseId();
      if (!lid) {
        console.warn('[autoCreateClient] No licenseId');
        return null;
      }
      const { data, error } = await supabase
        .from('clients')
        .insert({ user_id: currentUser.id, license_id: lid, name })
        .select('id')
        .single();
      if (error) {
        console.warn('[autoCreateClient] Insert error:', error.message);
        return null;
      }
      return data?.id || null;
    } catch { return null; }
  }, [licenseId]);

  const handleQuickCreateDriver = useCallback(async (name: string, driverType: string = 'cdi') => {
    // Parse "LASTNAME FIRSTNAME" into parts
    const parts = name.trim().split(/\s+/);
    const lastName = parts[0] || name;
    const firstName = parts.slice(1).join(' ') || '';
    const driver: import('@/types').Driver = {
      id: `driver_${Date.now()}`,
      name: name.trim(),
      firstName,
      lastName,
      baseSalary: 0,
      hourlyRate: 12.5,
      hoursPerDay: 8,
      patronalCharges: 45,
      mealAllowance: 15.96,
      overnightAllowance: 0,
      workingDaysPerMonth: 21.67,
      sundayBonus: 0,
      nightBonus: 0,
      seniorityBonus: 0,
      unloadingBonus: 0,
    };
    const ok = await createDriver(driver, (driverType as 'cdi' | 'cdd' | 'interim'));
    if (ok) {
      fetchDrivers();
    }
  }, [createDriver, fetchDrivers]);

  // Mon-Sun (7 days)
  const weekDays = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => addDays(currentWeekStart, i));
  }, [currentWeekStart]);
  // Immobilisations (Gestion de parc) : signalées sur le planning.
  const { downtimes } = useVehicleDowntimes(licenseId);
  const vehicleDownOn = useCallback((vehicleId: string | null | undefined, day: Date) => {
    const d = downtimesFor(downtimes, vehicleId, format(day, 'yyyy-MM-dd'))[0];
    return d ? `${reasonLabel(d.reason)}${d.info ? ` · ${d.info}` : ''}` : null;
  }, [downtimes]);

  // Trigger search function
  const doSearch = useCallback(() => {
    const startDate = format(currentWeekStart, 'yyyy-MM-dd');
    const endDate = format(addDays(currentWeekStart, 6), 'yyyy-MM-dd');
    const filters: PlanningServerFilters = {};
    if (searchQuery.trim()) filters.search = searchQuery.trim();
    if (filterClient) filters.clientId = filterClient;
    if (filterSector) filters.sectorManager = filterSector;
    fetchEntries(startDate, endDate, false, filters);
    setHasSearched(true);
  }, [currentWeekStart, searchQuery, filterClient, filterSector, fetchEntries]);

  // Charge automatiquement la semaine en cours dès l'ouverture de la page (et à chaque
  // changement de semaine) : toutes les lignes (conducteurs, tournées) s'affichent tout de
  // suite, sans avoir besoin de lancer une recherche au préalable. La recherche et les
  // filtres ci-dessous ne servent plus qu'à affiner ensuite ce qui est déjà affiché.
  useEffect(() => {
    doSearch();
  }, [currentWeekStart]); // eslint-disable-line react-hooks/exhaustive-deps

  // Re-fetch when background import completes, in sync with the current filters.
  useEffect(() => {
    if (importProgress.completedAt > 0) {
      const startDate = format(currentWeekStart, 'yyyy-MM-dd');
      const endDate = format(addDays(currentWeekStart, 6), 'yyyy-MM-dd');
      const filters: PlanningServerFilters = {};
      if (searchQuery.trim()) filters.search = searchQuery.trim();
      if (filterClient) filters.clientId = filterClient;
      if (filterSector) filters.sectorManager = filterSector;
      const timer = setTimeout(() => fetchEntries(startDate, endDate, true, filters), 500);
      return () => clearTimeout(timer);
    }
  }, [importProgress.completedAt]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    fetchVehicles();
    fetchDrivers();
  }, [fetchVehicles, fetchDrivers]);

  const handlePreviousWeek = () => setCurrentWeekStart(prev => subWeeks(prev, 1));
  const handleNextWeek = () => setCurrentWeekStart(prev => addWeeks(prev, 1));
  const handleToday = () => setCurrentWeekStart(startOfWeek(new Date(), { weekStartsOn: 1 }));

  const getDriverDisplay = useCallback((driverId: string | null) => {
    if (!driverId) return null;
    const driver = allDrivers.find(d => d.id === driverId);
    if (!driver) return null;
    const name = driver.firstName && driver.lastName
      ? `${driver.firstName} ${driver.lastName}`
      : driver.name || '';
    return { name, type: driver.contractType || 'cdi' };
  }, [allDrivers]);

  const getClientName = useCallback((clientId: string | null) => {
    if (!clientId) return null;
    const client = clients.find(c => c.id === clientId);
    return clientLabel(client) || null;
  }, [clients]);

  // Build traction groups
  const tractionGroups = useMemo((): TractionGroup[] => {
    const map = new Map<string, PlanningEntry[]>();
    entries.forEach(e => {
      const key = tractionKey(e);
      const arr = map.get(key) || [];
      arr.push(e);
      map.set(key, arr);
    });

    const groups: TractionGroup[] = [];
    for (const [, groupEntries] of map) {
      const first = groupEntries[0];
      groups.push({
        tourName: first.tour_name || 'Sans nom',
        missionOrder: first.mission_order,
        sectorManager: first.sector_manager,
        clientId: first.client_id,
        driverId: first.driver_id,
        entries: groupEntries,
      });
    }
    groups.sort((a, b) => a.tourName.localeCompare(b.tourName));
    return groups;
  }, [entries]);

  // Unique sector managers for filter
  const sectorManagers = useMemo(() => {
    const set = new Set<string>();
    tractionGroups.forEach(g => { if (g.sectorManager) set.add(g.sectorManager); });
    return Array.from(set).sort();
  }, [tractionGroups]);

  // Filter groups
  const filteredGroups = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return tractionGroups.filter(g => {
      if (filterSector && g.sectorManager !== filterSector) return false;
      if (filterClient && g.clientId !== filterClient) return false;
      if (filterDay) {
        const dayIdx = DAY_COLUMNS.find(d => d.label === filterDay)?.idx;
        if (dayIdx !== undefined) {
          const dayDate = format(addDays(currentWeekStart, dayIdx), 'yyyy-MM-dd');
          const hasEntry = g.entries.some(e => e.planning_date === dayDate);
          if (!hasEntry) return false;
        }
      }
      if (q) {
        const clientName = getClientName(g.clientId) || '';
        const driverInfo = getDriverDisplay(g.driverId);
        const driverName = driverInfo?.name || '';
        // Search in: tour name, ODM, sector manager, client name, driver name, day notes
        const dayNotes = g.entries.map(e => e.notes || '').join(' ');
        const haystack = [
          g.tourName,
          g.missionOrder || '',
          g.sectorManager || '',
          clientName,
          driverName,
          dayNotes,
        ].join(' ').toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [tractionGroups, filterSector, filterClient, filterDay, currentWeekStart, searchQuery, getClientName, getDriverDisplay]);

  const getGroupEntryForDay = (group: TractionGroup, date: Date): PlanningEntry | undefined => {
    const dateStr = format(date, 'yyyy-MM-dd');
    return group.entries.find(e => e.planning_date === dateStr);
  };

  // La ligne se modifie ici, dans le planning (avant : une ligne liée à une tournée
  // enregistrée renvoyait vers « Tournées »). Le panneau garde un lien vers la tournée.
  const handleRowClick = (group: TractionGroup) => {
    setSelectedGroup(group);
    setIsDetailOpen(true);
  };

  // Case d'un jour : conducteur / remarque du jour, ou ajout du jour s'il n'existait pas.
  const handleSetDay = useCallback(async (group: TractionGroup, date: Date, driverId: string | null, note: string | null) => {
    const dateStr = format(date, 'yyyy-MM-dd');
    const existing = group.entries.find(e => e.planning_date === dateStr);
    if (existing) return updateEntry(existing.id, { driver_id: driverId, notes: note });
    const base = group.entries[0];
    const created = await createEntry({
      planning_date: dateStr,
      driver_id: driverId,
      notes: note,
      tour_name: base?.tour_name ?? group.tourName,
      mission_order: base?.mission_order ?? null,
      client_id: base?.client_id ?? null,
      vehicle_id: base?.vehicle_id ?? null,
      start_time: base?.start_time ?? null,
      end_time: base?.end_time ?? null,
      origin_address: base?.origin_address ?? null,
      destination_address: base?.destination_address ?? null,
      sector_manager: base?.sector_manager ?? null,
      saved_tour_id: base?.saved_tour_id ?? null,
      parent_tour_id: base?.parent_tour_id ?? null,
      recurring_days: base?.recurring_days ?? [],
    });
    return !!created;
  }, [updateEntry, createEntry]);

  const handleRemoveDay = useCallback((entry: PlanningEntry) => deleteEntry(entry.id), [deleteEntry]);

  const dayFilterLabels = DAY_COLUMNS.map(d => d.label);

  // Bon de commande lu → tournée ponctuelle préremplie (le jour du chargement).
  const fromOrder = (o: PurchaseOrder) => {
    const date = o.pickup.date && /^\d{4}-\d{2}-\d{2}$/.test(o.pickup.date) ? o.pickup.date : format(new Date(), 'yyyy-MM-dd');
    const dow = (new Date(`${date}T00:00:00`).getDay() + 6) % 7;
    const n = normName(o.client_name);
    const client = n ? clients.find((c) => { const a = normName(c.company || c.name); return !!a && (a.includes(n) || n.includes(a)); }) : undefined;
    const name = [o.client_name, o.order_reference].filter(Boolean).join(' — ') || `Commande du ${date.split('-').reverse().join('/')}`;
    setTourPrefill({
      tour_name: name,
      client_id: client?.id ?? null,
      recurring_days: [dow],
      is_all_year: false,
      start_date: date,
      end_date: date,
      start_time: o.pickup.time_from || null,
      end_time: o.delivery.time_to || o.delivery.time_from || null,
      origin_address: [o.pickup.company, placeAddress(o.pickup)].filter(Boolean).join(', ') || null,
      destination_address: [o.delivery.company, placeAddress(o.delivery)].filter(Boolean).join(', ') || null,
      notes: orderNotes(o) || null,
    });
    setIsTourDialogOpen(true);
  };

  const liveNames = Object.fromEntries(allDrivers.map((d) => [d.id, d.firstName && d.lastName ? `${d.firstName} ${d.lastName}` : d.name || 'Conducteur']));

  return (
    <div className="space-y-4 h-full flex flex-col">
      <LiveDriversDialog open={liveOpen} onOpenChange={setLiveOpen} names={liveNames} />
      <PurchaseOrderImportDialog open={orderOpen} onOpenChange={setOrderOpen} licenseId={licenseId} onRead={fromOrder} target="la tournée" />
      {/* Header */}
      <div className="flex items-center justify-between flex-shrink-0 flex-wrap gap-2">
        <div>
          <h1 className="text-2xl font-bold">{t("Planning")}</h1>
          <p className="text-muted-foreground text-sm">{t("Cliquez sur un jour pour changer le conducteur, sur le nom de la ligne pour tout modifier")}</p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Button variant="default" size="sm" onClick={() => setIsTourDialogOpen(true)} className="gap-1.5">
            <Plus className="h-4 w-4" /> {t("Ajouter une tournée")}
          </Button>
          <Button variant="outline" size="sm" onClick={() => setIsImportDialogOpen(true)} className="gap-1.5">
            <Upload className="h-4 w-4" /> {t("Importer Excel")}
          </Button>
          <Button variant="outline" size="sm" onClick={() => setOrderOpen(true)} className="gap-1.5">
            <Sparkles className="h-4 w-4" /> {t("Bon de commande")}
          </Button>
          <Button variant="outline" size="sm" onClick={() => setLiveOpen(true)} className="gap-1.5">
            <Radio className="h-4 w-4" /> {t("Suivi en direct")}
          </Button>

          <div className="h-6 w-px bg-border mx-1" />

          <Button variant="outline" size="sm" onClick={handleToday}>{t("Aujourd'hui")}</Button>
          <Button variant="outline" size="icon" onClick={handlePreviousWeek}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <div className="min-w-[200px] text-center font-medium">
            <span className="flex items-center justify-center gap-2 text-sm">
              <CalendarIcon className="h-4 w-4" />
              {t("Semaine du")} {currentWeekStart.toLocaleDateString(dateLocale(), { day: 'numeric', month: 'long', year: 'numeric' })}
            </span>
          </div>
          <Button variant="outline" size="icon" onClick={handleNextWeek}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Filters */}
      <PlanningFilters
        sectorManagers={sectorManagers}
        clients={clients}
        days={dayFilterLabels}
        selectedSector={filterSector}
        selectedClient={filterClient}
        selectedDay={filterDay}
        onSectorChange={setFilterSector}
        onClientChange={setFilterClient}
        onDayChange={setFilterDay}
      />

      {/* Uncreated drivers banner */}
      <UncreatedDriversBanner drivers={allDrivers} onCreateDriver={handleQuickCreateDriver} />

      {/* Unassigned drivers alert */}
      {hasSearched && !loading && (() => {
        const unassignedDays: { day: string; count: number; dayIdx: number }[] = [];
        DAY_COLUMNS.forEach((col) => {
          const day = weekDays[col.idx];
          if (!day) return;
          const dateStr = format(day, 'yyyy-MM-dd');
          const dayEntries = entries.filter(e => e.planning_date === dateStr);
          const withoutDriver = dayEntries.filter(e => !e.driver_id && !e.notes);
          if (withoutDriver.length > 0) {
            unassignedDays.push({ day: col.label, count: withoutDriver.length, dayIdx: col.idx });
          }
        });
        if (unassignedDays.length === 0) return null;
        const total = unassignedDays.reduce((s, d) => s + d.count, 0);

        const handleDayClick = (dayIdx: number) => {
          const day = weekDays[dayIdx];
          if (!day) return;
          const dateStr = format(day, 'yyyy-MM-dd');
          // Find the first traction group that has an unassigned entry on this day
          const group = filteredGroups.find(g =>
            g.entries.some(e => e.planning_date === dateStr && !e.driver_id && !e.notes)
          );
          if (group) {
            handleRowClick(group);
          }
        };

        return (
          <div className="flex items-center gap-2 p-3 bg-destructive/10 border border-destructive/30 rounded-lg text-sm">
            <AlertCircle className="h-4 w-4 text-destructive flex-shrink-0" />
            <span className="flex-1">
              <strong>{total}</strong> traction{total > 1 ? 's' : ''} {t("sans conducteur assigné :")}{' '}
              {unassignedDays.map((d, i) => (
                <span key={d.dayIdx}>
                  {i > 0 && ', '}
                  <button
                    className="underline font-medium hover:text-destructive transition-colors"
                    onClick={() => handleDayClick(d.dayIdx)}
                  >
                    {d.day} ({d.count})
                  </button>
                </span>
              ))}
            </span>
          </div>
        );
      })()}

      {/* Search bar + count */}
      <div className="flex items-center gap-3 flex-shrink-0">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder={t("Rechercher une ligne, un conducteur, un ODM…")}
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') doSearch(); }}
            className="pl-9 h-9 text-sm"
          />
          {searchQuery && (
            <button onClick={() => setSearchQuery('')} className="absolute right-2.5 top-1/2 -translate-y-1/2">
              <X className="h-3.5 w-3.5 text-muted-foreground hover:text-foreground" />
            </button>
          )}
        </div>
        <Button variant="default" size="sm" onClick={doSearch} className="gap-1.5">
          <Search className="h-4 w-4" /> {t("Rechercher")}
        </Button>
        {hasSearched && (
          <Badge variant="secondary" className="text-xs whitespace-nowrap">
            {filteredGroups.length} ligne{filteredGroups.length > 1 ? 's' : ''}
          </Badge>
        )}
      </div>

      <DowntimeAlert licenseId={licenseId} from={format(weekDays[0], 'yyyy-MM-dd')} to={format(weekDays[6], 'yyyy-MM-dd')} labels={new Map(vehicles.map((v) => [v.id, v.name]))} />

      {/* Grid */}
      <Card className="flex-1 overflow-hidden">
        <CardContent className="p-0 h-full">
          {loading ? (
            <div className="flex items-center justify-center h-64">
              <div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full" />
            </div>
          ) : filteredGroups.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-64 text-muted-foreground gap-4">
              <Filter className="h-10 w-10 text-muted-foreground/50" />
              <p>
                {searchQuery || filterSector || filterClient || filterDay
                  ? t("Aucun résultat pour cette recherche/ce filtre.")
                  : t("Aucune tournée planifiée cette semaine.")}
              </p>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => setIsTourDialogOpen(true)}>
                  <Plus className="h-4 w-4 mr-1" /> {t("Ajouter")}
                </Button>
                <Button variant="outline" size="sm" onClick={() => setIsImportDialogOpen(true)}>
                  <Upload className="h-4 w-4 mr-1" /> {t("Importer")}
                </Button>
              </div>
            </div>
          ) : (
            <VirtualizedGrid
              filteredGroups={filteredGroups}
              weekDays={weekDays}
              getDriverDisplay={getDriverDisplay}
              getClientName={getClientName}
              getGroupEntryForDay={getGroupEntryForDay}
              handleRowClick={handleRowClick}
              drivers={allDrivers}
              onSetDay={handleSetDay}
              onRemoveDay={handleRemoveDay}
              vehicleDownOn={vehicleDownOn}
            />
          )}
        </CardContent>
      </Card>

      {/* Detail panel (Sheet) */}
      {selectedGroup && (
        <PlanningRowDetailPanel
          open={isDetailOpen}
          onOpenChange={setIsDetailOpen}
          entries={tractionGroups.find(g => g.tourName === selectedGroup.tourName && g.missionOrder === selectedGroup.missionOrder)?.entries ?? selectedGroup.entries}
          allEntries={entries}
          clients={clients}
          drivers={allDrivers}
          vehicles={vehicles.filter(v => v.isActive && v.type === 'tracteur')}
          onUpdateEntry={updateEntry}
          onDeleteEntry={deleteEntry}
          onDeleteTraction={async () => {
            const ok = await deleteTourInWeek(selectedGroup.tourName, currentWeekStart);
            if (ok) {
              const startDate = format(currentWeekStart, 'yyyy-MM-dd');
              const endDate = format(addDays(currentWeekStart, 6), 'yyyy-MM-dd');
              await fetchEntries(startDate, endDate);
            }
            return ok;
          }}
          onSyncToSavedTour={async (savedTourId, updates) => {
            await supabase
              .from('saved_tours')
              .update({
                ...updates,
                stops: updates.stops ? (updates.stops as unknown as Json) : undefined,
              })
              .eq('id', savedTourId);
          }}
        />
      )}

      {/* Add Tour Dialog */}
      <AddTourDialog
        open={isTourDialogOpen}
        onOpenChange={(o) => { setIsTourDialogOpen(o); if (!o) setTourPrefill(null); }}
        prefill={tourPrefill}
        clients={clients}
        drivers={allDrivers}
        vehicles={vehicles.filter(v => v.isActive && v.type === 'tracteur')}
        onSave={async (input, weeksAhead) => {
          const ok = await createTour(input, weeksAhead);
          if (ok) {
            setHasSearched(true);
            const startDate = format(currentWeekStart, 'yyyy-MM-dd');
            const endDate = format(addDays(currentWeekStart, 6), 'yyyy-MM-dd');
            await fetchEntries(startDate, endDate);
          }
          return ok;
        }}
      />

      {/* Import Dialog */}
      <ImportPlanningDialog
        open={isImportDialogOpen}
        onOpenChange={setIsImportDialogOpen}
        vehicles={vehicles.filter(v => v.isActive && v.type === 'tracteur')}
        drivers={allDrivers}
        clients={clients}
        weekStartDate={currentWeekStart}
        onAutoCreateClient={autoCreateClient}
        onImport={async (importEntries, onProgress) => {
          const ok = await importExcelPlanningWeek(importEntries, currentWeekStart, onProgress);
          if (ok) {
            setHasSearched(true);
            await new Promise(r => setTimeout(r, 500));
            const startDate = format(currentWeekStart, 'yyyy-MM-dd');
            const endDate = format(addDays(currentWeekStart, 6), 'yyyy-MM-dd');
            await fetchEntries(startDate, endDate);
          }
          return ok;
        }}
      />
    </div>
  );
}
