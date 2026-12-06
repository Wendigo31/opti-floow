import { t } from '@/lib/i18n';
// Vehicle types for the fleet management
export interface VehicleMaintenance {
  id: string;
  type: 'mines' | 'revision' | 'vidange' | 'pneumatiques' | 'freinage' | 'other';
  name: string;
  intervalKm: number; // Kilométrage entre chaque entretien
  lastKm: number; // Dernier kilométrage effectué
  lastDate: string; // Date du dernier entretien
  cost: number; // Coût moyen de l'entretien
  notes?: string;
}

export interface VehicleTire {
  brand: string;
  model: string;
  size: string;
  position: 'avant' | 'arriere' | 'remorque';
  pricePerUnit: number;
  quantity: number;
  durabilityKm: number; // Durée de vie en km
  lastChangeKm: number;
  lastChangeDate: string;
}

// Disponibilité opérationnelle du véhicule — distincte d'isActive (qui sert à
// l'archivage) : un véhicule actif peut très bien être temporairement
// indisponible (entretien, accident...), ce que l'app ne pouvait pas encore
// représenter avant cet ajout.
export type VehicleAvailabilityStatus = 'disponible' | 'entretien' | 'accidente' | 'indisponible';

export interface Vehicle {
  id: string;
  name: string;
  licensePlate: string;
  brand: string;
  model: string;
  year: number;
  type: VehicleTypeValue;
  /** Libellé libre quand le type est « Sur mesure / autre ». */
  customType?: string;

  // Disponibilité (absent sur les véhicules créés avant cet ajout : à traiter
  // comme 'disponible', voir getVehicleAvailabilityStatus ci-dessous)
  availabilityStatus?: VehicleAvailabilityStatus;
  availabilityNote?: string; // ex: date de retour d'entretien prévue, détail de l'accident...
  
  // Dimensions
  length: number; // mètres
  width: number; // mètres
  height: number; // mètres
  weight: number; // kg (PTAC)
  axles: number;
  
  // Consommation
  fuelConsumption: number; // L/100km
  fuelType: 'diesel' | 'b100' | 'gnv' | 'electric';
  adBlueConsumption: number; // L/100km
  
  // Kilométrage
  currentKm: number;
  
  // Coûts
  purchasePrice: number;
  monthlyLeasing: number;
  insuranceCost: number; // Annuel
  sinisterCharge: number; // Charge sinistre annuelle
  
  // Amortissement (optionnel pour compatibilité)
  depreciationYears?: number; // Durée d'amortissement en années (0 = pas d'amortissement)
  residualValue?: number; // Valeur résiduelle en €
  depreciationMethod?: 'linear' | 'degressive' | 'km'; // Méthode d'amortissement
  expectedLifetimeKm?: number; // Durée de vie estimée en km (pour méthode km)
  
  // Entretiens
  maintenances: VehicleMaintenance[];
  
  // Pneus
  tires: VehicleTire[];
  
  // Méta
  createdAt: string;
  updatedAt: string;
  isActive: boolean;
  notes?: string;
}

export const defaultVehicle: Omit<Vehicle, 'id' | 'createdAt' | 'updatedAt'> = {
  name: '',
  licensePlate: '',
  brand: '',
  model: '',
  year: new Date().getFullYear(),
  type: 'tracteur',
  availabilityStatus: 'disponible',
  availabilityNote: '',
  length: 16.5,
  width: 2.55,
  height: 4,
  weight: 44000,
  axles: 5,
  fuelConsumption: 32,
  fuelType: 'diesel',
  adBlueConsumption: 1.5,
  currentKm: 0,
  purchasePrice: 0,
  monthlyLeasing: 0,
  insuranceCost: 0,
  sinisterCharge: 0,
  depreciationYears: 5,
  residualValue: 0,
  depreciationMethod: 'linear',
  expectedLifetimeKm: 600000,
  maintenances: [],
  tires: [],
  isActive: true,
  notes: '',
};

export const depreciationMethods = [
  { value: 'linear', label: t("Linéaire"), description: t("Amortissement constant chaque année") },
  { value: 'degressive', label: t("Dégressif"), description: t("Amortissement plus élevé les premières années") },
  { value: 'km', label: t("Par kilomètre"), description: t("Basé sur le kilométrage parcouru") },
] as const;

export const maintenanceTypes = [
  { value: 'mines', label: t("Contrôle technique (MINES)") },
  { value: 'revision', label: t("Révision complète") },
  { value: 'vidange', label: 'Vidange moteur' },
  { value: 'pneumatiques', label: 'Pneumatiques' },
  { value: 'freinage', label: t("Système de freinage") },
  { value: 'other', label: 'Autre' },
] as const;

// Vehicle types - Trailers are now managed separately
// Tous types de tracteurs et porteurs (demande nov. 2026), et « Sur mesure » avec un libellé libre.
export const vehicleTypes = [
  { value: 'tracteur', label: 'Tracteur routier 4x2' },
  { value: 'tracteur_6x2', label: 'Tracteur 6x2' },
  { value: 'tracteur_6x4', label: 'Tracteur 6x4 (TP / lourd)' },
  { value: 'tracteur_8x4', label: 'Tracteur 8x4 (convoi exceptionnel)' },
  { value: 'tracteur_gnv', label: 'Tracteur GNV / bioGNV' },
  { value: 'tracteur_electrique', label: t("Tracteur électrique") },
  { value: 'porteur', label: 'Porteur 19 t' },
  { value: 'porteur_26t', label: 'Porteur 26 t' },
  { value: 'porteur_32t', label: 'Porteur 32 t (8x4)' },
  { value: 'porteur_caisse', label: 'Porteur caisse' },
  { value: 'porteur_frigo', label: 'Porteur frigorifique' },
  { value: 'porteur_plateau', label: 'Porteur plateau / grue' },
  { value: 'porteur_benne', label: 'Porteur benne' },
  { value: 'porteur_citerne', label: 'Porteur citerne' },
  { value: 'porteur_toupie', label: t("Porteur toupie / malaxeur béton") },
  { value: 'porteur_fond_mouvant', label: 'Porteur fond mouvant' },
  { value: 'porteur_ampliroll', label: 'Porteur ampliroll / multibenne' },
  { value: 'porteur_hydrocureur', label: 'Porteur hydrocureur / aspiratrice' },
  { value: 'porteur_4x4_chantier', label: 'Porteur 4x4 / 6x6 chantier' },
  { value: 'porteur_12t', label: t("Porteur 7,5 à 12 t") },
  { value: 'fourgon', label: t("Fourgon / VUL (moins de 3,5 t)") },
  { value: 'other', label: t("Sur mesure / autre") },
] as const;
export type VehicleTypeValue = (typeof vehicleTypes)[number]['value'];
/** Libellé à afficher (le libellé libre pour un véhicule sur mesure). */
export const vehicleTypeLabel = (v: { type?: string; customType?: string }) =>
  (v.type === 'other' && v.customType?.trim()) || vehicleTypes.find((x) => x.value === v.type)?.label || t("Véhicule");

export const vehicleAvailabilityStatuses: readonly {
  value: VehicleAvailabilityStatus;
  label: string;
  colorClass: string; // classes Tailwind pour un badge (texte+fond+bordure)
}[] = [
  { value: 'disponible', label: 'Disponible', colorClass: 'bg-emerald-500/15 text-emerald-600 border-emerald-500/30' },
  { value: 'entretien', label: t("En entretien"), colorClass: 'bg-amber-500/15 text-amber-600 border-amber-500/30' },
  { value: 'accidente', label: t("Accidenté"), colorClass: 'bg-destructive/15 text-destructive border-destructive/30' },
  { value: 'indisponible', label: 'Indisponible', colorClass: 'bg-muted text-muted-foreground border-border' },
] as const;

/** Les véhicules créés avant cet ajout n'ont pas ce champ : traités comme 'disponible'. */
export function getVehicleAvailabilityStatus(vehicle: Pick<Vehicle, 'availabilityStatus'>): VehicleAvailabilityStatus {
  return vehicle.availabilityStatus ?? 'disponible';
}

export const fuelTypes = [
  { value: 'diesel', label: 'Gazole' },
  { value: 'b100', label: 'Bio-Gazole (B100)' },
  { value: 'gnv', label: 'GNV (Gaz)' },
  { value: 'electric', label: t("Électrique") },
] as const;

export const tirePositions = [
  { value: 'avant', label: 'Essieu avant' },
  { value: 'arriere', label: t("Essieux arrière") },
  { value: 'remorque', label: 'Remorque' },
] as const;

export function generateVehicleId(): string {
  return `veh_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}
