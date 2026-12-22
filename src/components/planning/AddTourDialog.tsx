import { clientLabel } from '@/lib/clientLabel';
import { useState, useEffect } from 'react';
import { useSavedTours } from '@/hooks/useSavedTours';
import { useDriverAbsences } from '@/hooks/useDriverAbsences';
import { getOverlappingAbsences, formatAbsencePeriod } from '@/utils/driverAbsenceOverlap';
import type { SavedTour } from '@/types/savedTour';
 import {
   Dialog,
   DialogContent,
   DialogHeader,
   DialogTitle,
   DialogFooter,
 } from '@/components/ui/dialog';
 import { Button } from '@/components/ui/button';
 import { Input } from '@/components/ui/input';
 import { Label } from '@/components/ui/label';
 import { Textarea } from '@/components/ui/textarea';
 import { Switch } from '@/components/ui/switch';
 import {
   Select,
   SelectContent,
   SelectItem,
   SelectTrigger,
   SelectValue,
 } from '@/components/ui/select';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { Plus, UserPlus, Save, FileText, ChevronDown, Loader2, AlertTriangle } from 'lucide-react';
import { t } from '@/lib/i18n';
 import { dayLabels, fullDayLabels } from '@/types/planning';
 import type { TourInput } from '@/types/planning';
 import type { Vehicle } from '@/types/vehicle';
 import type { Driver } from '@/types';
 import type { ClientWithCreator } from '@/hooks/useClients';
 import { format } from 'date-fns';
 
 interface AddTourDialogProps {
   open: boolean;
   onOpenChange: (open: boolean) => void;
   clients: ClientWithCreator[];
   drivers: Driver[];
   vehicles: Vehicle[];
   onSave: (input: TourInput, weeksAhead?: number) => Promise<boolean>;
   /** Champs préremplis (ex. lus sur un bon de commande). */
   prefill?: Partial<TourInput> | null;
 }
 
 export function AddTourDialog({
   open,
   onOpenChange,
   clients,
   drivers,
   vehicles,
   onSave,
   prefill,
 }: AddTourDialogProps) {
   const [formData, setFormData] = useState<TourInput>({
     tour_name: '',
     vehicle_id: '',
     client_id: null,
     driver_id: null,
     recurring_days: [],
     is_all_year: false,
     start_date: format(new Date(), 'yyyy-MM-dd'),
     end_date: null,
     start_time: null,
     end_time: null,
     origin_address: null,
     destination_address: null,
     mission_order: null,
     notes: null,
     relay_driver_id: null,
     relay_location: null,
     relay_time: null,
     saved_tour_id: null,
   });

   useEffect(() => {
     if (open && prefill) setFormData((prev) => ({ ...prev, ...prefill }));
   }, [open, prefill]);
   const [showRelay, setShowRelay] = useState(false);
   const [weeksAhead, setWeeksAhead] = useState(4);
   const [isSubmitting, setIsSubmitting] = useState(false);
  const [showSavedTours, setShowSavedTours] = useState(false);
  
  // Load saved tours
  const { tours: savedTours, loading: loadingSavedTours } = useSavedTours();

  // Absences conducteur en conflit avec la période de la mission — purement
  // informatif (n'empêche pas l'enregistrement, l'utilisateur reste décideur).
  const { absences } = useDriverAbsences();
  const driverAbsenceConflicts = getOverlappingAbsences(
    absences, formData.driver_id, formData.start_date, formData.end_date
  );
  const relayAbsenceConflicts = getOverlappingAbsences(
    absences, formData.relay_driver_id, formData.start_date, formData.end_date
  );

   const toggleDay = (dayIndex: number) => {
     setFormData(prev => ({
       ...prev,
       recurring_days: prev.recurring_days.includes(dayIndex)
         ? prev.recurring_days.filter(d => d !== dayIndex)
         : [...prev.recurring_days, dayIndex].sort((a, b) => a - b),
     }));
   };
 
   const selectAllWeekdays = () => {
     setFormData(prev => ({
       ...prev,
       recurring_days: [0, 1, 2, 3, 4], // Lun-Ven
     }));
   };
 
   const selectAllDays = () => {
     setFormData(prev => ({
       ...prev,
       recurring_days: [0, 1, 2, 3, 4, 5, 6],
     }));
   };
 
  const loadFromSavedTour = (tour: SavedTour) => {
    // Conducteurs de la tournée reconnus parmi ceux de la société (sinon champ vide, à choisir ici).
    const known = (tour.driver_ids || []).filter(id => drivers.some(d => d.id === id));
    setFormData(prev => ({
      ...prev,
      tour_name: tour.name,
      client_id: tour.client_id || null,
      driver_id: known[0] || prev.driver_id || null,
      saved_tour_id: tour.id,
      vehicle_id: tour.vehicle_id || prev.vehicle_id,
      origin_address: tour.origin_address || null,
      destination_address: tour.destination_address || null,
      notes: tour.notes || null,
      relay_driver_id: known[1] || null,
    }));
    
    if (known.length > 1) {
      setShowRelay(true);
    }
    
    setShowSavedTours(false);
  };

   const handleSubmit = async (e: React.FormEvent) => {
     e.preventDefault();
     if (!formData.tour_name || formData.recurring_days.length === 0) {
       return;
     }
     
     setIsSubmitting(true);
     const success = await onSave(formData, formData.is_all_year ? 52 : weeksAhead);
     setIsSubmitting(false);
     
     if (success) {
       onOpenChange(false);
       // Reset form
       setFormData({
         tour_name: '',
         vehicle_id: '',
         client_id: null,
         driver_id: null,
         recurring_days: [],
         is_all_year: false,
         start_date: format(new Date(), 'yyyy-MM-dd'),
         end_date: null,
         start_time: null,
         end_time: null,
         origin_address: null,
         destination_address: null,
         mission_order: null,
         notes: null,
         relay_driver_id: null,
         relay_location: null,
         relay_time: null,
         saved_tour_id: null,
       });
       setShowRelay(false);
     }
   };
 
   return (
     <Dialog open={open} onOpenChange={onOpenChange}>
       <DialogContent className="w-[90vw] max-w-4xl h-[85vh] flex flex-col overflow-hidden">
         <DialogHeader>
           <DialogTitle className="flex items-center gap-2">
             <Plus className="h-5 w-5" />
             {t("Ajouter une tournée")}
           </DialogTitle>
         </DialogHeader>
 
          <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
           <div className="flex-1 overflow-y-auto space-y-4 pr-2">
            {/* Load from saved tours */}
            <Collapsible open={showSavedTours} onOpenChange={setShowSavedTours}>
              <CollapsibleTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  className="w-full justify-between"
                >
                  <span className="flex items-center gap-2">
                    <FileText className="h-4 w-4" />
                    {t("Charger depuis une tournée enregistrée")}
                    {savedTours.length > 0 && (
                      <Badge variant="secondary" className="ml-2">
                        {savedTours.length}
                      </Badge>
                    )}
                  </span>
                  <ChevronDown className={`h-4 w-4 transition-transform ${showSavedTours ? 'rotate-180' : ''}`} />
                </Button>
              </CollapsibleTrigger>
              <CollapsibleContent className="mt-2">
                <div className="border rounded-lg p-2 bg-muted/30">
                  {loadingSavedTours ? (
                    <div className="flex items-center justify-center py-4">
                      <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                      <span className="ml-2 text-sm text-muted-foreground">{t("Chargement...")}</span>
                    </div>
                  ) : savedTours.length === 0 ? (
                    <p className="text-sm text-muted-foreground text-center py-4">
                      {t("Aucune tournée enregistrée")}
                    </p>
                  ) : (
                    <ScrollArea className="h-48">
                      <div className="space-y-1">
                        {savedTours.map((tour) => (
                          <button
                            key={tour.id}
                            type="button"
                            onClick={() => loadFromSavedTour(tour)}
                            className="w-full text-left p-2 rounded hover:bg-accent transition-colors"
                          >
                            <div className="font-medium text-sm">{tour.name}</div>
                            <div className="text-xs text-muted-foreground truncate">
                              {tour.origin_address} → {tour.destination_address}
                            </div>
                            <div className="flex items-center gap-2 mt-1">
                              <span className="text-xs text-muted-foreground">
                                {tour.distance_km} km
                              </span>
                              {tour.driver_ids && tour.driver_ids.length > 1 && (
                                <Badge variant="outline" className="text-xs">
                                  {tour.driver_ids.length} conducteurs
                                </Badge>
                              )}
                            </div>
                          </button>
                        ))}
                      </div>
                    </ScrollArea>
                  )}
                </div>
              </CollapsibleContent>
            </Collapsible>

           {/* Tour name and Vehicle */}
           {/* Tour name */}
           <div className="space-y-2">
             <Label htmlFor="tour_name">{t("Nom de la tournée *")}</Label>
             <Input
               id="tour_name"
               value={formData.tour_name}
               onChange={(e) => setFormData(prev => ({ ...prev, tour_name: e.target.value }))}
               placeholder={t("Ex: Navette Paris-Lyon")}
               required
             />
           </div>
 
           {/* Link to a real saved tour, so this mission feeds the Prévisionnel */}
           <div className="space-y-2">
             <Label>{t("Tournée liée (pour le Prévisionnel)")}</Label>
             <Select
               value={formData.saved_tour_id || ''}
               onValueChange={(value) => setFormData(prev => ({ ...prev, saved_tour_id: value === 'none' ? null : (value || null) }))}
             >
               <SelectTrigger>
                 <SelectValue placeholder={t("Aucune (mission non comptée dans le Prévisionnel)")} />
               </SelectTrigger>
               <SelectContent>
                 <SelectItem value="none">{t("Aucune")}</SelectItem>
                 {savedTours.map((tour) => (
                   <SelectItem key={tour.id} value={tour.id}>
                     {tour.name} — {tour.revenue ? `${tour.revenue} €` : t("sans tarif")}
                   </SelectItem>
                 ))}
               </SelectContent>
             </Select>
             <p className="text-xs text-muted-foreground">
               {t("Sans tournée liée, cette mission apparaît dans le Planning mais pas dans le Prévisionnel (Comptabilité/Direction).")}
             </p>
           </div>

           {/* Days selection */}
           <div className="space-y-3">
             <div className="flex items-center justify-between">
               <Label>{t("Jours de circulation *")}</Label>
               <div className="flex gap-2">
                 <Button type="button" variant="outline" size="sm" onClick={selectAllWeekdays}>
                   {t("Lun-Ven")}
                 </Button>
                 <Button type="button" variant="outline" size="sm" onClick={selectAllDays}>
                   {t("Tous")}
                 </Button>
               </div>
             </div>
             <div className="flex gap-2 flex-wrap">
               {dayLabels.map((label, index) => (
                 <button
                   key={index}
                   type="button"
                   onClick={() => toggleDay(index)}
                   className={`
                     px-4 py-2 rounded-lg font-medium text-sm transition-colors
                     ${formData.recurring_days.includes(index)
                       ? 'bg-primary text-primary-foreground'
                       : 'bg-muted hover:bg-muted/80 text-muted-foreground'
                     }
                   `}
                 >
                   {label}
                 </button>
               ))}
             </div>
             {/* Rappel affiché une fois le nom saisi (le bouton reste grisé sans jour) ; plus en rouge à l'ouverture (22/12). */}
             {formData.tour_name.trim() !== '' && formData.recurring_days.length === 0 && (
               <p className="text-xs text-destructive">{t("Sélectionnez au moins un jour")}</p>
             )}
           </div>
 
           {/* Time and Client/Driver */}
           <div className="grid grid-cols-4 gap-4">
             <div className="space-y-2">
               <Label htmlFor="start_time">{t("Heure début")}</Label>
               <Input
                 id="start_time"
                 type="time"
                 value={formData.start_time || ''}
                 onChange={(e) => setFormData(prev => ({ ...prev, start_time: e.target.value || null }))}
               />
             </div>
             <div className="space-y-2">
               <Label htmlFor="end_time">{t("Heure fin")}</Label>
               <Input
                 id="end_time"
                 type="time"
                 value={formData.end_time || ''}
                 onChange={(e) => setFormData(prev => ({ ...prev, end_time: e.target.value || null }))}
               />
             </div>
             <div className="space-y-2">
               <Label>{t("Client")}</Label>
               <Select
                 value={formData.client_id || ''}
                  onValueChange={(value) => setFormData(prev => ({ ...prev, client_id: value === 'none' ? null : (value || null) }))}
               >
                 <SelectTrigger>
                   <SelectValue placeholder={t("Client")} />
                 </SelectTrigger>
                 <SelectContent>
                    <SelectItem value="none">{t("Aucun")}</SelectItem>
                   {clients.map((client) => (
                     <SelectItem key={client.id} value={client.id}>
                       {clientLabel(client)}
                     </SelectItem>
                   ))}
                 </SelectContent>
               </Select>
             </div>
             <div className="space-y-2">
               <Label>{t("Conducteur")}</Label>
               <Select
                 value={formData.driver_id || ''}
                  onValueChange={(value) => setFormData(prev => ({ ...prev, driver_id: value === 'none' ? null : (value || null) }))}
               >
                 <SelectTrigger>
                   <SelectValue placeholder={t("Conducteur")} />
                 </SelectTrigger>
                 <SelectContent>
                    <SelectItem value="none">{t("Aucun")}</SelectItem>
                   {drivers.map((driver) => (
                     <SelectItem key={driver.id} value={driver.id}>
                       {driver.name}
                     </SelectItem>
                   ))}
                 </SelectContent>
               </Select>
               {!formData.driver_id && (
                 <p className="text-xs text-muted-foreground mt-1">
                   {t("Sans conducteur, les jours apparaîtront en rouge dans le planning : un clic sur un jour permet d'en choisir un.")}
                 </p>
               )}
               {driverAbsenceConflicts.length > 0 && (
                 <p className="text-xs text-amber-600 flex items-start gap-1.5 mt-1">
                   <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                   <span>
                     {t("Ce conducteur est déclaré absent")} {formatAbsencePeriod(driverAbsenceConflicts[0])}{t(", période qui chevauche cette mission.")}
                   </span>
                 </p>
               )}
             </div>
           </div>

           {/* Relay Driver Toggle */}
           <div className="space-y-3">
             <Button
               type="button"
               variant="outline"
               size="sm"
               onClick={() => setShowRelay(!showRelay)}
               className="gap-2"
             >
               <UserPlus className="h-4 w-4" />
               {showRelay ? t("Masquer le relais") : t("Ajouter un relais")}
             </Button>
             
             {showRelay && (
               <div className="grid grid-cols-3 gap-4 p-4 bg-muted/50 rounded-lg">
                 <div className="space-y-2">
                   <Label>{t("Conducteur relais")}</Label>
                   <Select
                     value={formData.relay_driver_id || ''}
                      onValueChange={(value) => setFormData(prev => ({ ...prev, relay_driver_id: value === 'none' ? null : (value || null) }))}
                   >
                     <SelectTrigger>
                       <SelectValue placeholder={t("2ème conducteur")} />
                     </SelectTrigger>
                     <SelectContent>
                        <SelectItem value="none">{t("Aucun")}</SelectItem>
                       {drivers.filter(d => d.id !== formData.driver_id).map((driver) => (
                         <SelectItem key={driver.id} value={driver.id}>
                           {driver.name}
                         </SelectItem>
                       ))}
                     </SelectContent>
                   </Select>
                   {relayAbsenceConflicts.length > 0 && (
                     <p className="text-xs text-amber-600 flex items-start gap-1.5 mt-1">
                       <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                       <span>
                         {t("Ce conducteur relais est déclaré absent")} {formatAbsencePeriod(relayAbsenceConflicts[0])}{t(", période qui chevauche cette mission.")}
                       </span>
                     </p>
                   )}
                 </div>
                 <div className="space-y-2">
                   <Label htmlFor="relay_time">{t("Heure de relais")}</Label>
                   <Input
                     id="relay_time"
                     type="time"
                     value={formData.relay_time || ''}
                     onChange={(e) => setFormData(prev => ({ ...prev, relay_time: e.target.value || null }))}
                   />
                 </div>
                 <div className="space-y-2">
                   <Label htmlFor="relay_location">{t("Lieu de relais")}</Label>
                   <Input
                     id="relay_location"
                     value={formData.relay_location || ''}
                     onChange={(e) => setFormData(prev => ({ ...prev, relay_location: e.target.value || null }))}
                     placeholder={t("Ex: Aire de Mâcon")}
                   />
                 </div>
               </div>
             )}
           </div>
 
           {/* Addresses */}
           <div className="grid grid-cols-2 gap-4">
             <div className="space-y-2">
               <Label htmlFor="origin_address">{t("Adresse départ")}</Label>
               <Input
                 id="origin_address"
                 value={formData.origin_address || ''}
                 onChange={(e) => setFormData(prev => ({ ...prev, origin_address: e.target.value || null }))}
                 placeholder={t("Ex: Entrepôt Paris")}
               />
             </div>
             <div className="space-y-2">
               <Label htmlFor="destination_address">{t("Adresse arrivée")}</Label>
               <Input
                 id="destination_address"
                 value={formData.destination_address || ''}
                 onChange={(e) => setFormData(prev => ({ ...prev, destination_address: e.target.value || null }))}
                 placeholder={t("Ex: Entrepôt Lyon")}
               />
             </div>
           </div>
 
           {/* Mission Order */}
           <div className="space-y-2">
             <Label htmlFor="mission_order">{t("Ordre de mission")}</Label>
             <Textarea
               id="mission_order"
               value={formData.mission_order || ''}
               onChange={(e) => setFormData(prev => ({ ...prev, mission_order: e.target.value || null }))}
               placeholder={t("Instructions, références, contacts...")}
               rows={3}
             />
           </div>
 
            </div>
            <DialogFooter className="pt-4 border-t flex-shrink-0">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                {t("Annuler")}
              </Button>
              <Button 
                type="submit" 
                disabled={!formData.tour_name || formData.recurring_days.length === 0 || isSubmitting}
              >
                <Save className="h-4 w-4 mr-2" />
                {isSubmitting ? t("Création...") : t("Créer la tournée")}
              </Button>
            </DialogFooter>
          </form>
       </DialogContent>
     </Dialog>
   );
 }