import { clientLabel } from '@/lib/clientLabel';
import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetFooter,
} from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { SendRouteDialog } from '@/components/gps/SendRouteDialog';
import type { DriverRoute } from '@/lib/truckGps';
import { TruckGpsDialog } from '@/components/gps/TruckGpsDialog';
import { Navigation, Route as RouteIcon, Save, Copy, FileText, MapPin, Clock, UserPlus, Plus, Trash2, X, Link2, AlertTriangle, Sparkles, Loader2, Phone, Mail } from 'lucide-react';
import { DriverSearchSelect } from '@/components/planning/DriverSearchSelect';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useSavedTours } from '@/hooks/useSavedTours';
import { useDriverAbsences } from '@/hooks/useDriverAbsences';
import { getOverlappingAbsences, formatAbsencePeriod } from '@/utils/driverAbsenceOverlap';
import type { PlanningEntry, PlanningEntryInput } from '@/types/planning';
import type { Vehicle } from '@/types/vehicle';
import { getVehicleAvailabilityStatus, vehicleAvailabilityStatuses } from '@/types/vehicle';
import type { Driver } from '@/types';
import type { ClientWithCreator } from '@/hooks/useClients';
import { t, dateLocale } from '@/lib/i18n';

interface PlanningRowDetailPanelProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  entries: PlanningEntry[];
  allEntries?: PlanningEntry[];
  clients: ClientWithCreator[];
  drivers: Driver[];
  vehicles: Vehicle[];
  onUpdateEntry: (id: string, updates: Partial<PlanningEntryInput>) => Promise<boolean>;
  onDeleteEntry: (id: string) => Promise<boolean>;
  onDeleteTraction?: () => Promise<boolean>;
  onSyncToSavedTour?: (savedTourId: string, updates: Record<string, unknown>) => Promise<void>;
}

interface StopAddress {
  address: string;
  label?: string;
}

export function PlanningRowDetailPanel({
  open,
  onOpenChange,
  entries,
  allEntries = [],
  clients,
  drivers,
  vehicles,
  onUpdateEntry,
  onDeleteEntry,
  onDeleteTraction,
  onSyncToSavedTour,
}: PlanningRowDetailPanelProps) {
  const first = entries.length > 0 ? entries[0] : null;

  const [tourName, setTourName] = useState('');
  const [lineReference, setLineReference] = useState('');
  const [returnLineReference, setReturnLineReference] = useState('');
  const [missionOrder, setMissionOrder] = useState('');
  const [clientId, setClientId] = useState('');
  const [driverId, setDriverId] = useState('');
  const [vehicleId, setVehicleId] = useState('');
  const [gpsOpen, setGpsOpen] = useState(false);
  const [routeOpen, setRouteOpen] = useState(false);
  const [sectorManager, setSectorManager] = useState('');
  const [startTime, setStartTime] = useState('');
  const [originAddress, setOriginAddress] = useState('');
  const [destinationAddress, setDestinationAddress] = useState('');
  const [stops, setStops] = useState<StopAddress[]>([]);
  const [showRelay, setShowRelay] = useState(false);
  const [relayDriverId, setRelayDriverId] = useState('');
  const [relayTime, setRelayTime] = useState('');
  const [relayLocation, setRelayLocation] = useState('');
  const [isRewriting, setIsRewriting] = useState(false);
  const [savedTourId, setSavedTourId] = useState('');

  // Tournées réelles disponibles pour lier cette mission (alimente le Prévisionnel).
  const { tours: savedTours, loading: loadingSavedTours } = useSavedTours();
  const navigate = useNavigate();

  // Absences conducteur en conflit avec les dates concrètes de cette traction
  // — purement informatif, n'empêche pas l'enregistrement.
  const { absences } = useDriverAbsences();
  const missionDateRange = useMemo(() => {
    const dates = entries.map(e => e.planning_date).filter(Boolean).sort();
    if (dates.length === 0) return null;
    return { start: dates[0], end: dates[dates.length - 1] };
  }, [entries]);
  const driverAbsenceConflicts = missionDateRange
    ? getOverlappingAbsences(absences, driverId, missionDateRange.start, missionDateRange.end)
    : [];
  const relayAbsenceConflicts = missionDateRange
    ? getOverlappingAbsences(absences, relayDriverId, missionDateRange.start, missionDateRange.end)
    : [];

  useEffect(() => {
    if (open && first) {
      setTourName(first.tour_name || '');
      setLineReference(first.line_reference || '');
      setReturnLineReference(first.return_line_reference || '');
      setMissionOrder(first.mission_order || '');
      setClientId(first.client_id || '');
      setDriverId(first.driver_id || '');
      setVehicleId(first.vehicle_id || '');
      setSectorManager(first.sector_manager || '');
      setStartTime(first.start_time || '');
      setOriginAddress(first.origin_address || '');
      setDestinationAddress(first.destination_address || '');
      setStops(Array.isArray(first.stops) ? first.stops : []);
      setShowRelay(!!first.relay_driver_id);
      setRelayDriverId(first.relay_driver_id || '');
      setRelayTime(first.relay_time || '');
      setRelayLocation(first.relay_location || '');
      setSavedTourId(first.saved_tour_id || '');
    }
  }, [open, first?.id]);

  const clientName = useMemo(() => {
    const c = clients.find(c => c.id === clientId);
    return clientLabel(c);
  }, [clients, clientId]);

  const driverName = useMemo(() => {
    const d = drivers.find(d => d.id === driverId);
    return d?.firstName && d?.lastName ? `${d.firstName} ${d.lastName}` : d?.name || '';
  }, [drivers, driverId]);

  if (!first) return null;

  const handleSaveAll = async () => {
    const updates: Partial<PlanningEntryInput> = {
      tour_name: tourName || null,
      line_reference: lineReference || null,
      return_line_reference: returnLineReference || null,
      mission_order: missionOrder || null,
      client_id: clientId || null,
      driver_id: driverId || null,
      vehicle_id: vehicleId || null,
      sector_manager: sectorManager || null,
      start_time: startTime || null,
      origin_address: originAddress || null,
      destination_address: destinationAddress || null,
      stops: stops.filter(s => s.address.trim()),
      relay_driver_id: showRelay ? (relayDriverId || null) : null,
      relay_time: showRelay ? (relayTime || null) : null,
      relay_location: showRelay ? (relayLocation || null) : null,
      saved_tour_id: savedTourId || null,
    };

    let success = true;
    // Le titulaire remplace l'ancien titulaire (et les jours sans conducteur), mais pas les
    // remplaçants choisis jour par jour dans le planning.
    const previousHolder = first.driver_id || null;
    for (const entry of entries) {
      const keepsReplacement = entry.driver_id && entry.driver_id !== previousHolder;
      const ok = await onUpdateEntry(entry.id, keepsReplacement ? { ...updates, driver_id: entry.driver_id } : updates);
      if (!ok) success = false;
    }

    // Sync to linked saved tour if exists
    if (success && savedTourId && onSyncToSavedTour) {
      try {
        await onSyncToSavedTour(savedTourId, {
          name: tourName || 'Sans nom',
          origin_address: originAddress || '',
          destination_address: destinationAddress || '',
          stops: stops.filter(s => s.address.trim()),
          client_id: clientId || null,
          vehicle_id: vehicleId || null,
          driver_ids: driverId ? [driverId] : [],
          notes: missionOrder || null,
        });
      } catch (e) {
        console.error('Error syncing to saved tour:', e);
      }
    }

    if (success) {
      toast.success(t("{0} entrée(s) mise(s) à jour", entries.length));
      onOpenChange(false);
    }
  };

  const handleDeleteDay = async (entryId: string) => {
    if (!confirm(t("Supprimer cette journée du planning ?"))) return;
    await onDeleteEntry(entryId);
    if (entries.length <= 1) onOpenChange(false);
  };

  const handleDeleteTraction = async () => {
    if (!confirm(t("Supprimer toute la traction \"{0}\" sur cette semaine ?", tourName || 'Sans nom'))) return;
    if (onDeleteTraction) {
      const ok = await onDeleteTraction();
      if (ok) onOpenChange(false);
    } else {
      // Fallback: delete all entries one by one
      for (const entry of entries) {
        await onDeleteEntry(entry.id);
      }
      onOpenChange(false);
    }
  };

  const addStop = () => {
    setStops(prev => [...prev, { address: '', label: '' }]);
  };

  const updateStop = (index: number, field: 'address' | 'label', value: string) => {
    setStops(prev => prev.map((s, i) => i === index ? { ...s, [field]: value } : s));
  };

  const removeStop = (index: number) => {
    setStops(prev => prev.filter((_, i) => i !== index));
  };

  const handleRewriteODM = async () => {
    if (!missionOrder.trim()) return;
    setIsRewriting(true);
    try {
      const { data, error } = await supabase.functions.invoke('rewrite-mission-order', {
        body: {
          missionOrder,
          tourName,
          driverName,
          clientName,
          originAddress,
          destinationAddress,
          startTime,
        },
      });
      if (error) throw error;
      if (data?.error) {
        toast.error(data.error);
        return;
      }
      if (data?.rewritten) {
        setMissionOrder(data.rewritten);
        toast.success(t("Ordre de mission reformulé par l'IA"));
      }
    } catch (e) {
      console.error('Rewrite ODM error:', e);
      toast.error(t("Impossible de reformuler l'ordre de mission"));
    } finally {
      setIsRewriting(false);
    }
  };

  const generateDriverText = () => {
    const lines: string[] = [];
    lines.push(`📋 ORDRE DE MISSION`);
    if (lineReference) lines.push(`Réf. ligne : ${lineReference}`);
    if (returnLineReference) lines.push(`Réf. retour : ${returnLineReference}`);
    lines.push(`Ligne : ${tourName || 'Non définie'}`);
    if (clientName) lines.push(`Client : ${clientName}`);
    if (driverName) lines.push(`Conducteur : ${driverName}`);
    if (startTime) lines.push(`Prise de service : ${startTime}`);
    
    lines.push('');
    lines.push('📍 ITINÉRAIRE');
    if (originAddress) lines.push(`Départ : ${originAddress}`);
    stops.filter(s => s.address.trim()).forEach((s, i) => {
      const label = s.label ? ` (${s.label})` : '';
      lines.push(`Étape ${i + 1}${label} : ${s.address}`);
    });
    if (destinationAddress) lines.push(`Arrivée : ${destinationAddress}`);
    
    if (relayDriverId && showRelay) {
      const rd = drivers.find(d => d.id === relayDriverId);
      const rdName = rd?.firstName && rd?.lastName ? `${rd.firstName} ${rd.lastName}` : rd?.name || '';
      lines.push('');
      lines.push(`🔄 RELAIS`);
      lines.push(`Conducteur relais : ${rdName}`);
      if (relayTime) lines.push(`Heure : ${relayTime}`);
      if (relayLocation) lines.push(`Lieu : ${relayLocation}`);
    }
    if (missionOrder) {
      lines.push('');
      lines.push(`📝 INSTRUCTIONS`);
      lines.push(missionOrder);
    }
    const text = lines.join('\n');
    navigator.clipboard.writeText(text);
    toast.success(t("Texte copié dans le presse-papier"));
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-[480px] sm:max-w-[480px] overflow-y-auto">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            🚚 {tourName || t("Ligne sans nom")}
            <Badge variant="secondary" className="text-xs">{entries.length} jours</Badge>
            {savedTourId && (
              <button
                type="button"
                onClick={() => navigate(`/tours?openTour=${savedTourId}`)}
                title={t("Ouvrir la tournée enregistrée (tarif, ordre de mission)")}
              >
                <Badge variant="outline" className="text-xs gap-1 text-primary border-primary/30 hover:bg-primary/10">
                  <Link2 className="h-3 w-3" /> {t("Voir la tournée")}
                </Badge>
              </button>
            )}
          </SheetTitle>
        </SheetHeader>

        <div className="space-y-4 mt-6">
          {/* Ligne / Tour name */}
          <div className="space-y-1.5">
            <Label className="text-xs">{t("Ligne (nom de tournée)")}</Label>
            <Input value={tourName} onChange={e => setTourName(e.target.value)} placeholder={t("Nom de la ligne")} />
          </div>

          {/* Assignation à une tournée réelle — c'est ce lien qui fait apparaître
              la mission dans le Prévisionnel (Comptabilité/Direction). */}
          <div className="space-y-1.5">
            <Label className="text-xs flex items-center gap-1"><Link2 className="h-3 w-3" /> {t("Tournée liée (Prévisionnel)")}</Label>
            <Select
              value={savedTourId || '_none'}
              onValueChange={v => {
                const id = v === '_none' ? '' : v;
                setSavedTourId(id);
                // Lier une tournée reprend son conducteur et son véhicule si la ligne n'en a pas encore :
                // plus besoin de repasser par « Tournées » pour mettre un conducteur.
                const tt = savedTours.find(x => x.id === id);
                const tourDriver = tt?.driver_ids?.find(d => drivers.some(dr => dr.id === d));
                if (tt && !driverId && tourDriver) setDriverId(tourDriver);
                if (tt && !vehicleId && tt.vehicle_id && vehicles.some(vh => vh.id === tt.vehicle_id)) setVehicleId(tt.vehicle_id);
                if (tt && !clientId && tt.client_id) setClientId(tt.client_id);
              }}
              disabled={loadingSavedTours}
            >
              <SelectTrigger><SelectValue placeholder={t("Aucune tournée liée")} /></SelectTrigger>
              <SelectContent>
                <SelectItem value="_none">{t("Aucune")}</SelectItem>
                {savedTours.map(tt => (
                  <SelectItem key={tt.id} value={tt.id}>
                    {tt.name} — {tt.revenue ? `${tt.revenue} €` : t("sans tarif")}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-[10px] text-muted-foreground">
              {savedTourId
                ? t("Chaque jour planifié de cette mission compte dans le Prévisionnel du mois correspondant, avec le CA et le coût réel de la tournée liée.")
                : t("Sans tournée liée, cette mission reste visible dans le Planning mais n'apparaît pas dans le Prévisionnel.")}
            </p>
          </div>

          {/* Line references */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs">{t("Référence ligne")}</Label>
              <Input value={lineReference} onChange={e => setLineReference(e.target.value)} placeholder={t("Réf. aller")} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">{t("Référence retour")}</Label>
              <Input value={returnLineReference} onChange={e => setReturnLineReference(e.target.value)} placeholder={t("Réf. retour")} />
            </div>
          </div>

          {/* Client */}
          <div className="space-y-1.5">
            <Label className="text-xs">{t("Client")}</Label>
            <Select value={clientId || '_none'} onValueChange={v => setClientId(v === '_none' ? '' : v)}>
              <SelectTrigger><SelectValue placeholder={t("Client")} /></SelectTrigger>
              <SelectContent>
                <SelectItem value="_none">{t("Aucun")}</SelectItem>
                {clients.map(c => <SelectItem key={c.id} value={c.id}>{clientLabel(c)}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          {/* Sector manager */}
          <div className="space-y-1.5">
            <Label className="text-xs">{t("Responsable secteur")}</Label>
            <Input value={sectorManager} onChange={e => setSectorManager(e.target.value)} placeholder={t("Nom du responsable")} />
          </div>

          {/* Driver */}
          <div className="space-y-1.5">
            <Label className="text-xs">{t("Conducteur titulaire")}</Label>
            <DriverSearchSelect
              drivers={drivers}
              value={driverId}
              onChange={v => setDriverId(v)}
              placeholder={t("Rechercher un conducteur...")}
            />
            {driverAbsenceConflicts.length > 0 && (
              <p className="text-xs text-amber-600 flex items-start gap-1.5 mt-1.5">
                <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                <span>
                  {t("Ce conducteur est déclaré absent")} {formatAbsencePeriod(driverAbsenceConflicts[0])}{t(", période qui chevauche cette mission.")}
                </span>
              </p>
            )}
            {/* Driver contact info */}
            {(() => {
              const selectedDriver = drivers.find(d => d.id === driverId);
              if (!selectedDriver || (!selectedDriver.phone && !selectedDriver.email)) return null;
              return (
                <div className="flex items-center gap-2 mt-1.5 p-2 rounded-md bg-muted/40 border">
                  {selectedDriver.phone && (
                    <a
                      href={`tel:${selectedDriver.phone}`}
                      className="inline-flex items-center gap-1.5 text-xs text-primary hover:underline"
                      onClick={e => e.stopPropagation()}
                    >
                      <Phone className="h-3 w-3" />
                      {selectedDriver.phone}
                    </a>
                  )}
                  {selectedDriver.phone && selectedDriver.email && (
                    <span className="text-muted-foreground text-xs">·</span>
                  )}
                  {selectedDriver.email && (
                    <a
                      href={`mailto:${selectedDriver.email}`}
                      className="inline-flex items-center gap-1.5 text-xs text-primary hover:underline"
                      onClick={e => e.stopPropagation()}
                    >
                      <Mail className="h-3 w-3" />
                      {selectedDriver.email}
                    </a>
                  )}
                </div>
              );
            })()}
          </div>

          {/* Vehicle */}
          <div className="space-y-1.5">
            <Label className="text-xs">{t("Véhicule")}</Label>
            <Select value={vehicleId || '_none'} onValueChange={v => setVehicleId(v === '_none' ? '' : v)}>
              <SelectTrigger><SelectValue placeholder={t("Véhicule")} /></SelectTrigger>
              <SelectContent>
                <SelectItem value="_none">{t("Aucun")}</SelectItem>
                {vehicles.map(v => {
                  const isGeneric = !v.licensePlate;
                  // Check if this registered vehicle is already used on any date of this traction's entries
                  const isConflict = !isGeneric && entries.length > 0 && allEntries.some(e =>
                    e.vehicle_id === v.id &&
                    entries.some(te => te.planning_date === e.planning_date) &&
                    !entries.some(te => te.id === e.id)
                  );
                  const availability = getVehicleAvailabilityStatus(v);
                  const isUnavailable = availability !== 'disponible';
                  const availabilityLabel = vehicleAvailabilityStatuses.find(s => s.value === availability)?.label;
                  return (
                    <SelectItem key={v.id} value={v.id} disabled={isConflict}>
                      <div className="flex items-center gap-2">
                        {isGeneric ? (
                          <Badge variant="outline" className="text-[10px] px-1 py-0 h-4 font-normal">{t("TYPE")}</Badge>
                        ) : (
                          <Badge variant="secondary" className="text-[10px] px-1 py-0 h-4 font-normal">{v.licensePlate}</Badge>
                        )}
                        <span>{v.name}</span>
                        {isConflict && <span className="text-destructive text-[10px]">{t("(Déjà affecté)")}</span>}
                        {!isConflict && isUnavailable && (
                          <span className="text-amber-600 text-[10px]">({availabilityLabel})</span>
                        )}
                      </div>
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
            {/* Info about generic vehicles */}
            {vehicleId && vehicles.find(v => v.id === vehicleId && !v.licensePlate) && (
              <p className="text-[10px] text-muted-foreground">
                {t("ℹ️ Véhicule-type : peut être utilisé sur plusieurs tractions")}
              </p>
            )}
          </div>

          {/* Time */}
          <div className="space-y-1.5">
            <Label className="text-xs flex items-center gap-1"><Clock className="h-3 w-3" /> {t("Heure prise de service")}</Label>
            <Input type="time" value={startTime} onChange={e => setStartTime(e.target.value)} />
          </div>

          {/* Addresses - Origin */}
          <div className="space-y-1.5">
            <Label className="text-xs flex items-center gap-1"><MapPin className="h-3 w-3" /> {t("Adresse de départ")}</Label>
            <Input value={originAddress} onChange={e => setOriginAddress(e.target.value)} placeholder={t("Adresse de départ")} />
          </div>

          {/* Intermediate stops */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-xs flex items-center gap-1"><MapPin className="h-3 w-3" /> {t("Étapes intermédiaires")}</Label>
              <Button type="button" variant="ghost" size="sm" onClick={addStop} className="gap-1 text-xs h-7">
                <Plus className="h-3 w-3" /> {t("Ajouter")}
              </Button>
            </div>
            {stops.map((stop, i) => (
              <div key={i} className="flex gap-2 items-start">
                <div className="flex-1 space-y-1">
                  <Input
                    value={stop.address}
                    onChange={e => updateStop(i, 'address', e.target.value)}
                    placeholder={t("Adresse étape {0}", i + 1)}
                    className="text-xs h-8"
                  />
                  <Input
                    value={stop.label || ''}
                    onChange={e => updateStop(i, 'label', e.target.value)}
                    placeholder={t("Label (optionnel)")}
                    className="text-xs h-7 text-muted-foreground"
                  />
                </div>
                <Button type="button" variant="ghost" size="icon" className="h-8 w-8 shrink-0" onClick={() => removeStop(i)}>
                  <X className="h-3 w-3" />
                </Button>
              </div>
            ))}
          </div>

          {/* Destination */}
          <div className="space-y-1.5">
            <Label className="text-xs flex items-center gap-1"><MapPin className="h-3 w-3" /> {t("Adresse d'arrivée")}</Label>
            <Input value={destinationAddress} onChange={e => setDestinationAddress(e.target.value)} placeholder={t("Adresse d'arrivée")} />
          </div>

          {/* Relay */}
          <div>
            <Button type="button" variant="outline" size="sm" onClick={() => setShowRelay(!showRelay)} className="gap-1 text-xs">
              <UserPlus className="h-3 w-3" />
              {showRelay ? 'Masquer relais' : t("Ajouter relais")}
            </Button>
            {showRelay && (
              <div className="grid grid-cols-1 gap-3 mt-3 p-3 rounded-lg bg-muted/30 border">
                <div className="space-y-1.5">
                  <Label className="text-xs">{t("Conducteur relais")}</Label>
                  <DriverSearchSelect
                    drivers={drivers}
                    value={relayDriverId}
                    onChange={v => setRelayDriverId(v)}
                    placeholder={t("Rechercher un relais...")}
                    excludeId={driverId}
                  />
                  {relayAbsenceConflicts.length > 0 && (
                    <p className="text-xs text-amber-600 flex items-start gap-1.5 mt-1.5">
                      <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                      <span>
                        {t("Ce conducteur relais est déclaré absent")} {formatAbsencePeriod(relayAbsenceConflicts[0])}{t(", période qui chevauche cette mission.")}
                      </span>
                    </p>
                  )}
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">{t("Heure relais")}</Label>
                  <Input type="time" value={relayTime} onChange={e => setRelayTime(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">{t("Lieu relais")}</Label>
                  <Input value={relayLocation} onChange={e => setRelayLocation(e.target.value)} placeholder={t("Aire de...")} />
                </div>
              </div>
            )}
          </div>

          {/* Mission orders are now managed in the Tours page (linked via saved_tour_id). */}
          {savedTourId && (
            <div className="p-3 rounded-lg bg-primary/5 border border-primary/20 text-xs text-muted-foreground">
              {t("📋 L'ordre de mission de cette tournée est désormais géré dans la page")} <strong>{t("Tournées")}</strong>{t(". Cliquez sur la traction sur le planning pour ouvrir directement la tournée liée.")}
            </div>
          )}

          {/* Delete section */}
          <div className="pt-4 border-t space-y-2">
            <Label className="text-xs text-destructive font-medium">{t("Zone de suppression")}</Label>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" className="gap-1 text-destructive border-destructive/30 hover:bg-destructive/10 text-xs" onClick={handleDeleteTraction}>
                <Trash2 className="h-3 w-3" /> {t("Supprimer toute la traction (")}{entries.length} {t("jours)")}
              </Button>
            </div>
            {entries.length > 1 && (
              <div className="space-y-1 mt-2">
                <p className="text-[10px] text-muted-foreground">{t("Ou supprimer des jours individuels :")}</p>
                <div className="flex flex-wrap gap-1">
                  {entries.map(entry => (
                    <Button
                      key={entry.id}
                      variant="ghost"
                      size="sm"
                      className="text-[10px] h-6 px-2 hover:text-destructive hover:bg-destructive/10"
                      onClick={() => handleDeleteDay(entry.id)}
                    >
                      <X className="h-2.5 w-2.5 mr-0.5" />
                      {new Date(entry.planning_date + 'T00:00').toLocaleDateString(dateLocale(), { weekday: 'short', day: 'numeric' })}
                    </Button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        <SheetFooter className="mt-6 flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="secondary"
            className="gap-1"
            disabled={!originAddress.trim() && !destinationAddress.trim()}
            title={!originAddress.trim() && !destinationAddress.trim() ? t("Renseignez l’adresse de départ ou d’arrivée") : t("Guidage camion vers le chargement puis la livraison")}
            onClick={() => setGpsOpen(true)}
          >
            <Navigation className="h-3 w-3" /> {t("GPS poids lourd")}
          </Button>
          {/* Itinéraire prédéfini envoyé dans l'appli du conducteur (tous les jours de la ligne) */}
          <Button
            size="sm"
            variant="secondary"
            className="gap-1"
            disabled={!driverId || (!originAddress.trim() && !destinationAddress.trim())}
            title={!driverId ? t("Affectez d’abord un conducteur") : t("Trajet poids lourd imposé, guidé dans l’appli du conducteur")}
            onClick={() => setRouteOpen(true)}
          >
            <RouteIcon className="h-3 w-3" /> {first?.driver_route ? t("Itinéraire envoyé") : t("Envoyer l’itinéraire")}
          </Button>
          <Button variant="outline" size="sm" onClick={generateDriverText} className="gap-1">
            <Copy className="h-3 w-3" /> {t("Générer texte conducteur")}
          </Button>
          <Button size="sm" onClick={handleSaveAll} className="gap-1">
            <Save className="h-3 w-3" /> {t("Enregistrer tout")}
          </Button>
        </SheetFooter>
      </SheetContent>
      <SendRouteDialog
        open={routeOpen}
        onOpenChange={setRouteOpen}
        title={tourName}
        driverName={drivers.find(d => d.id === driverId)?.name}
        current={(first?.driver_route as unknown as DriverRoute | null) ?? null}
        stops={[
          { label: t("Chargement"), address: originAddress },
          ...stops.filter(st => st.address.trim()).map((st, i) => ({ label: st.label || t("Étape {0}", i + 1), address: st.address })),
          { label: t("Livraison"), address: destinationAddress },
        ].filter(st => st.address.trim())}
        truck={(() => {
          const v = vehicles.find(vh => vh.id === vehicleId);
          return v ? { weight: v.weight, height: v.height, length: v.length, width: v.width, axles: v.axles } : null;
        })()}
        onSave={async (route) => {
          let ok = true;
          for (const entry of entries) {
            ok = (await onUpdateEntry(entry.id, { driver_route: route as never })) && ok;
          }
          return ok;
        }}
      />
      <TruckGpsDialog
        open={gpsOpen}
        onOpenChange={setGpsOpen}
        title={tourName}
        stops={[
          { label: t("Chargement"), address: originAddress },
          ...stops.filter(st => st.address.trim()).map((st, i) => ({ label: st.label || t("Étape {0}", i + 1), address: st.address })),
          { label: t("Livraison"), address: destinationAddress },
        ].filter(st => st.address.trim())}
        truck={(() => {
          const v = vehicles.find(vh => vh.id === vehicleId);
          return v ? { weight: v.weight, height: v.height, length: v.length, width: v.width, axles: v.axles } : null;
        })()}
      />
    </Sheet>
  );
}
