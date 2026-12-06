/**

 * SOURCE UNIQUE de la navigation authentifiée.

 *

 * Regroupe les pages EXISTANTES par catégorie métier. Le lanceur d'accueil, la

 * barre latérale et le menu mobile consomment tous cette même configuration

 * pour rester cohérents.

 *

 * Aucune nouvelle fonctionnalité n'est créée ici : chaque entrée pointe vers

 * une route déjà existante dans src/App.tsx. Les règles d'accès réelles

 * (feature flags d'entreprise, restrictions par utilisateur, accès Direction)

 * sont conservées à l'identique.

 *

 * Ordre des catégories et des pages à l'intérieur de chacune : pensé comme un

 * flux de travail (du plus utilisé/central au plus annexe) —

 * Exploitation (le quotidien) → Géoloc (suivi en temps réel) → Gestion de

 * parc (les véhicules) → RH (les équipes) → Appels d'offres (gagner de

 * nouveaux contrats) → Comptabilité (enregistrer les coûts) → Gestion de

 * rentabilité (analyser la marge, la vue de synthèse).

 *

 * Paramètres (P.settings) n'apparaît dans AUCUN espace : l'écrou en haut à

 * droite de l'app (TopBar.tsx) donne déjà accès à /settings pour tout le

 * monde, un onglet dédié dans la Sidebar serait redondant.

 */

import {
  Receipt,
  Gauge,

  Calculator,

  Navigation,

  Route,

  CalendarDays,

  Layers,

  UserCircle,

  Truck,

  Users,

  UsersRound,

  Building2,

  BarChart3,

  TrendingUp,

  Sparkles,

  FileSpreadsheet,

  Boxes,

  MapPinned,

  History,

  Download,

  Warehouse,

  FileText,

  Gavel,
  Smartphone,
  FolderArchive,

  ShieldCheck,

  Settings as SettingsIcon,

  type LucideIcon,

  Wallet,
  Fuel,
  Wrench,
} from 'lucide-react';

import type { FeatureKey } from '@/hooks/useLicense';

import type { FeatureKey as UserFeatureKey } from '@/hooks/useUserFeatureOverrides';

import type { TeamRole } from '@/types/team';
import { t } from '@/lib/i18n';



export type NavCategoryId =

  | 'exploitation'

  | 'geoloc'

  | 'comptabilite'

  | 'rh'

  | 'parc'

  | 'palettes'

  | 'appels-offres'

  | 'rentabilite';



export interface NavPageConfig {

  to: string;

  icon: LucideIcon;

  label: string;

  /** Feature flag d'entreprise (admin). */

  requiredFeature?: FeatureKey;

  /** Restriction individuelle (par utilisateur). */

  userFeatureKey?: UserFeatureKey;
  /** Droits supplémentaires exigés (ex. « Voir les marges »), réglés par la Direction dans Équipe. */
  userFeatureKeys?: UserFeatureKey[];

  /** Visible uniquement par ces rôles métier (absent = tous les rôles). */

  allowedRoles?: TeamRole[];

}



export interface NavCategoryConfig {

  id: NavCategoryId;

  label: string;

  icon: LucideIcon;

  pages: NavPageConfig[];

  /** Espace visible uniquement par ces rôles métier (absent = tous les rôles). */

  allowedRoles?: TeamRole[];

  /**
   * Pages voisines regroupées sous une seule entrée du menu (premier chemin = entrée),
   * affichées en onglets en haut de la page (déc. 2026 : menus allégés). Les pages
   * restent dans `pages` : droits, forfait et audit ne changent pas.
   */
  groups?: string[][];

}



const P = {

  planning: { to: '/planning', icon: CalendarDays, label: t("Planning") },

  tours: { to: '/tours', icon: Route, label: t("Tournées"), requiredFeature: 'page_tours', userFeatureKey: 'page_tours' },

  lineMontage: { to: '/line-montage', icon: Layers, label: t("Création de ligne"), requiredFeature: 'ai_optimization' },

  clients: { to: '/clients', icon: UserCircle, label: t("Clients"), requiredFeature: 'page_clients', userFeatureKey: 'page_clients' },
  pallets: { to: '/pallets', icon: Boxes, label: t("Compte palettes"), userFeatureKey: 'page_clients' },

  vehicles: { to: '/vehicles', icon: Truck, label: t("Véhicules"), requiredFeature: 'page_vehicles', userFeatureKey: 'page_vehicles' },

  itinerary: { to: '/itinerary', icon: Navigation, label: t("Itinéraire & lignes"), requiredFeature: 'page_itinerary', userFeatureKey: 'page_itinerary' },

  aiAnalysis: { to: '/ai-analysis', icon: Sparkles, label: t("Analyse par IA"), requiredFeature: 'page_ai_analysis' },

  charges: { to: '/charges', icon: Building2, label: t("Charges fixes"), requiredFeature: 'page_charges', userFeatureKey: 'page_charges', userFeatureKeys: ['view_costs'], allowedRoles: ['direction', 'comptabilite'] },

  drivers: { to: '/drivers', icon: Users, label: t("Conducteurs"), requiredFeature: 'page_drivers', userFeatureKey: 'page_drivers' },

  team: { to: '/team', icon: UsersRound, label: t("Équipe"), allowedRoles: ['direction', 'rh'] },

  restrictions: { to: '/my-restrictions', icon: ShieldCheck, label: t("Mes accès") },

  calculator: { to: '/calculator', icon: Calculator, label: t("Calculateur"), requiredFeature: 'page_calculator', userFeatureKey: 'page_calculator' },

  dashboard: { to: '/dashboard', icon: BarChart3, label: t("Analyse"), requiredFeature: 'page_dashboard', userFeatureKey: 'page_dashboard', userFeatureKeys: ['view_margins'], allowedRoles: ['direction', 'comptabilite'] },

  forecast: { to: '/forecast', icon: TrendingUp, label: t("Prévisionnel"), requiredFeature: 'page_forecast', userFeatureKey: 'page_forecast', userFeatureKeys: ['view_profits'], allowedRoles: ['direction', 'comptabilite'] },

  fuel: { to: '/fuel', icon: Fuel, label: t("Carburant"), requiredFeature: 'page_vehicles', userFeatureKey: 'page_vehicles', allowedRoles: ['direction', 'exploitation', 'comptabilite'] },
  // Véhicules et remorques immobilisés (panne, entretien…), signalés dans le planning (déc. 2026).
  downtimes: { to: '/downtimes', icon: Wrench, label: t("Immobilisations"), requiredFeature: 'page_vehicles', userFeatureKey: 'page_vehicles' },
  vehicleReports: { to: '/vehicle-reports', icon: FileSpreadsheet, label: t("Rapports véhicules"), requiredFeature: 'page_vehicle_reports' },

  history: { to: '/history', icon: History, label: t("Historique des trajets"), requiredFeature: 'page_calculator', userFeatureKey: 'page_calculator' },

  install: { to: '/install', icon: Download, label: t("Installer l'application") },

  tenders: { to: '/tenders', icon: FileText, label: t("Devis par client"), userFeatureKeys: ['view_pricing'] },
  invoices: { to: '/invoices', icon: Receipt, label: t("Factures"), userFeatureKeys: ['view_pricing'], allowedRoles: ['direction', 'comptabilite'] },

  // Fiches de paie : même écran qu'OptiFret (RH prépare, Comptabilité / Direction valident).
  payslips: { to: '/payslips', icon: Wallet, label: t("Fiches de paie"), allowedRoles: ['direction', 'rh', 'comptabilite'] },
  // Pénalités : retenues des clients, retards de paiement, amendes et PV (nov. 2026).
  penalties: { to: '/penalties', icon: Gavel, label: t("Pénalités"), allowedRoles: ['direction', 'comptabilite', 'exploitation'] },
  // Expert-comptable : dossier comptable du mois et lien d'accès du cabinet (nov. 2026).
  // Remontées de l'appli OptiFlow Conducteur : heures, frais, contrôles, documents (nov. 2026).
  // Lecture des cartes conducteur du chronotachygraphe (.ddd) : temps de conduite et infractions (nov. 2026).
  tachograph: { to: '/tachograph', icon: Gauge, label: t("Relevés tachy"), allowedRoles: ['direction', 'rh', 'exploitation', 'comptabilite'] },
  driverActivity: { to: '/driver-activity', icon: Smartphone, label: t("Remontées conducteurs"), allowedRoles: ['direction', 'rh', 'exploitation', 'comptabilite'] },
  accountant: { to: '/accountant', icon: FolderArchive, label: t("Expert-comptable"), allowedRoles: ['direction', 'comptabilite'] },
  settings: { to: '/settings', icon: SettingsIcon, label: t("Paramètres"), requiredFeature: 'page_settings' },

} satisfies Record<string, NavPageConfig>;



/**
 * Une même page peut figurer dans plusieurs espaces quand elle sert à plusieurs métiers.
 * Menus allégés (déc. 2026) : Géoloc et Appels d'offres rentrent dans l'Exploitation,
 * Palettes devient un espace, et les pages voisines sont regroupées en onglets (`groups`).
 * Aucune page n'a disparu : chaque rôle garde exactement les mêmes accès.
 * « Installer l'application » reste ouverte à tous (lien dans les Paramètres).
 */
export const NAV_CATEGORIES: NavCategoryConfig[] = [
  {
    id: 'exploitation', label: t("Exploitation"), icon: Boxes,
    allowedRoles: ['direction', 'exploitation'],
    // Planning → tournées (itinéraire, analyse IA) → calcul d'un trajet → clients et devis.
    pages: [P.planning, P.tours, P.itinerary, P.aiAnalysis, P.calculator, P.history, P.clients, P.tenders],
    groups: [['/tours', '/itinerary', '/ai-analysis'], ['/calculator', '/history'], ['/clients', '/tenders']],
  },
  {
    id: 'parc', label: t("Gestion de parc"), icon: Warehouse,
    allowedRoles: ['direction', 'exploitation'],
    // Véhicules (et conducteurs qui les utilisent, rapports) → immobilisations → carburant.
    pages: [P.vehicles, P.drivers, P.vehicleReports, P.downtimes, P.fuel],
    groups: [['/vehicles', '/drivers', '/vehicle-reports']],
  },
  {
    id: 'palettes', label: t("Palettes"), icon: Boxes,
    allowedRoles: ['direction', 'exploitation'],
    pages: [P.pallets],
  },
  {
    id: 'rh', label: t("RH"), icon: Users,
    allowedRoles: ['direction', 'rh'],
    pages: [P.drivers, P.driverActivity, P.team, P.restrictions, P.tachograph, P.payslips, P.planning],
    groups: [['/drivers', '/driver-activity'], ['/team', '/my-restrictions']],
  },
  {
    id: 'comptabilite', label: t("Comptabilité"), icon: Building2,
    allowedRoles: ['direction', 'comptabilite'],
    pages: [P.invoices, P.clients, P.charges, P.penalties, P.accountant, P.payslips],
    groups: [['/invoices', '/clients'], ['/charges', '/penalties']],
  },
  {
    id: 'rentabilite', label: t("Pilotage"), icon: TrendingUp,
    allowedRoles: ['direction', 'comptabilite'],
    // La vue de synthèse (Analyse, IA, rapports véhicules) → prévisionnel → calculs et tournées passées.
    pages: [P.dashboard, P.aiAnalysis, P.vehicleReports, P.forecast, P.calculator, P.history, P.tours],
    groups: [['/dashboard', '/ai-analysis', '/vehicle-reports'], ['/calculator', '/history', '/tours']],
  },
];

/** Entrée du menu latéral : une page seule, ou un groupe de pages affichées en onglets. */
export interface NavMenuEntry {
  page: NavPageConfig;
  members: NavPageConfig[];
}

/** Entrées du menu d'un espace, à partir de ses pages visibles. */
export function getMenuEntries(category: NavCategoryConfig, visiblePages: NavPageConfig[] = category.pages): NavMenuEntry[] {
  const used = new Set<string>();
  const entries: NavMenuEntry[] = [];
  for (const page of visiblePages) {
    if (used.has(page.to)) continue;
    const group = category.groups?.find((g) => g.includes(page.to));
    const members = group
      ? group.map((to) => visiblePages.find((p) => p.to === to)).filter((p): p is NavPageConfig => !!p)
      : [page];
    members.forEach((m) => used.add(m.to));
    entries.push({ page: members[0] ?? page, members: members.length ? members : [page] });
  }
  return entries;
}

/** Onglets à afficher pour la page courante (au moins deux pages du même groupe). */
export function getPageTabs(category: NavCategoryConfig, visiblePages: NavPageConfig[], path: string | null): NavPageConfig[] {
  if (!path) return [];
  const entry = getMenuEntries(category, visiblePages).find((e) => e.members.some((m) => m.to === path));
  return entry && entry.members.length > 1 ? entry.members : [];
}



interface NavAccessContext {

  hasFeature: (feature: FeatureKey) => boolean;

  canAccessUserFeature: (feature: UserFeatureKey) => boolean;

  /** Conservé pour compat (quelques écrans ne lisent que ce booléen). */

  isDirection: boolean;

  /** Rôle métier de l'utilisateur courant (direction/exploitation/comptabilite/rh). */

  role?: TeamRole | null;

  /** Onglets désactivés pour la société depuis OptiCentral (chemins). */

  hiddenPaths?: string[];

}



/** Vrai si le rôle courant fait partie de la liste autorisée (absente = tous les rôles). */

function isRoleAllowed(allowedRoles: TeamRole[] | undefined, ctx: NavAccessContext): boolean {

  if (!allowedRoles || allowedRoles.length === 0) return true;

  if (ctx.isDirection) return true; // Direction voit toujours tout.

  return !!ctx.role && allowedRoles.includes(ctx.role);

}



/** Vrai si la page doit être visible pour l'utilisateur courant. */

export function canSeeNavPage(page: NavPageConfig, ctx: NavAccessContext): boolean {

  if (ctx.hiddenPaths?.includes(page.to)) return false;

  if (page.requiredFeature && !ctx.hasFeature(page.requiredFeature)) return false;

  if (page.userFeatureKey && !ctx.canAccessUserFeature(page.userFeatureKey)) return false;
  if (page.userFeatureKeys?.some((k) => !ctx.canAccessUserFeature(k))) return false;

  if (!isRoleAllowed(page.allowedRoles, ctx)) return false;

  return true;

}



/** Vrai si l'espace (catégorie) lui-même est accessible au rôle courant. */

/** Page ouverte nommément au rôle (allowedRoles de la page le cite). */
function pageNamesRole(page: NavPageConfig, ctx: NavAccessContext): boolean {
  return !!ctx.role && !!page.allowedRoles?.includes(ctx.role);
}

/**
 * Un espace est visible s'il est ouvert au rôle, ou s'il contient une page ouverte
 * nommément à ce rôle (ex. Relevés tachy pour l'Exploitation dans l'espace RH).
 */
export function canSeeNavCategory(category: NavCategoryConfig, ctx: NavAccessContext): boolean {
  return isRoleAllowed(category.allowedRoles, ctx) || category.pages.some((page) => pageNamesRole(page, ctx));
}

/** Page visible dans cet espace : dans un espace fermé au rôle, seules les pages qui le citent. */
export function canSeeNavPageIn(category: NavCategoryConfig, page: NavPageConfig, ctx: NavAccessContext): boolean {
  if (!canSeeNavPage(page, ctx)) return false;
  return isRoleAllowed(category.allowedRoles, ctx) || pageNamesRole(page, ctx);
}



/** Catégories accessibles au rôle, avec uniquement leurs pages visibles ; les catégories vides ou non autorisées sont omises. */

export function getVisibleNavCategories(ctx: NavAccessContext): (NavCategoryConfig & { pages: NavPageConfig[] })[] {

  return NAV_CATEGORIES

    .filter((category) => canSeeNavCategory(category, ctx))

    .map((category) => ({

      ...category,

      pages: category.pages.filter((page) => canSeeNavPageIn(category, page, ctx)),

    }))

    .filter((category) => category.pages.length > 0)

    // Un espace dont toutes les pages propres (absentes des autres espaces) sont fermées n'apporte

    // rien : « Appels d'offres » sans « Devis par client » en Essentiel, par exemple. Un espace

    // sans page propre (Géoloc) reste affiché tant qu'il lui reste une page.

    .filter((category) => {

      const own = ownPaths(category.id);

      return own.length === 0 || category.pages.some((page) => own.includes(page.to));

    });

}



/** Pages d'un espace qui ne figurent dans aucun autre espace. */

function ownPaths(categoryId: string): string[] {

  const category = NAV_CATEGORIES.find((c) => c.id === categoryId);

  if (!category) return [];

  const elsewhere = new Set(NAV_CATEGORIES.filter((c) => c.id !== categoryId).flatMap((c) => c.pages.map((p) => p.to)));

  return category.pages.map((p) => p.to).filter((to) => !elsewhere.has(to));

}



/** Alias de routes : une même page peut être joignable par plusieurs chemins. */

const PATH_ALIASES: Record<string, string> = {

  

};



/**

 * Catégorie active pour un chemin donné.

 * - `/espace/:categoryId` → la catégorie de l'espace ouvert.

 * - Route directe d'une page (ex. `/tours`) → la catégorie qui la contient.

 * - Accueil `/` et pages transversales (settings, etc.) → null (pas de barre latérale).

 */

export function getCategoryIdForPath(pathname: string): NavCategoryId | null {

  if (pathname.startsWith('/espace/')) {

    const id = pathname.split('/')[2] as NavCategoryId;

    return NAV_CATEGORIES.some((c) => c.id === id) ? id : null;

  }

  const target = PATH_ALIASES[pathname] ?? pathname;

  const category = NAV_CATEGORIES.find((c) => c.pages.some((p) => p.to === target));

  return category ? category.id : null;

}



/** Toutes les pages présentes dans au moins un espace. */

const NAV_PATHS = new Set(NAV_CATEGORIES.flatMap((c) => c.pages.map((p) => p.to)));



/**

 * Vrai si l'utilisateur peut ouvrir ce chemin. Une page de navigation n'est

 * ouverte que si elle est visible dans au moins un de ses espaces (rôle,

 * fonctionnalités, onglets désactivés par l'administrateur) : un lien direct

 * ne contourne donc pas le cloisonnement. Les pages hors espaces (accueil,

 * paramètres, espaces eux-mêmes…) restent ouvertes.

 */

export function canAccessPath(pathname: string, ctx: NavAccessContext): boolean {

  const target = PATH_ALIASES[pathname] ?? pathname;

  if (!NAV_PATHS.has(target)) return true;

  return getVisibleNavCategories(ctx).some((c) => c.pages.some((p) => p.to === target));

}



/** Pourquoi un onglet est fermé à l'utilisateur — même écran et mêmes textes qu'OptiFret et OptiXpress. */
export type LockReason = 'company' | 'feature' | 'user' | 'role';

export const LOCK_TEXT: Record<LockReason, { title: string; detail: string }> = {
  company: {
    title: t("Non inclus dans votre forfait"),
    detail: t("Cet onglet n'est pas activé pour votre société. Vous pouvez demander son activation à OptiGroup."),
  },
  feature: {
    title: t("Fonction désactivée"),
    detail: t("Cette fonction n'est pas activée pour votre société. Vous pouvez demander son activation à OptiGroup."),
  },
  user: {
    title: t("Accès retiré par votre direction"),
    detail: t("Votre direction a retiré cet onglet de vos accès. Adressez-vous à elle ou aux RH pour le récupérer."),
  },
  role: {
    title: t("Réservé à un autre rôle"),
    detail: t("Cet onglet ne fait pas partie des accès de votre rôle. Votre direction peut changer votre rôle dans l'équipe."),
  },
};

function pageLockReason(page: NavPageConfig, ctx: NavAccessContext): LockReason | null {
  if (ctx.hiddenPaths?.includes(page.to)) return 'company';
  if (page.requiredFeature && !ctx.hasFeature(page.requiredFeature)) return 'feature';
  if (page.userFeatureKey && !ctx.canAccessUserFeature(page.userFeatureKey)) return 'user';
  if (page.userFeatureKeys?.some((k) => !ctx.canAccessUserFeature(k))) return 'user';
  if (!isRoleAllowed(page.allowedRoles, ctx)) return 'role';
  return null;
}

/** Raison pour laquelle un chemin est fermé (null = ouvert ou hors menu), et nom de l'onglet. */
export function lockForPath(pathname: string, ctx: NavAccessContext): { reason: LockReason; label: string; path: string } | null {
  const target = PATH_ALIASES[pathname] ?? pathname;
  const pages = NAV_CATEGORIES.flatMap((c) =>
    c.pages
      .filter((p) => p.to === target)
      .map((p) => ({ p, reason: pageLockReason(p, ctx) ?? (isRoleAllowed(c.allowedRoles, ctx) || pageNamesRole(p, ctx) ? null : ('role' as LockReason)) })),
  );
  if (!pages.length || pages.some((x) => x.reason === null)) return null;
  for (const r of ['company', 'feature', 'user', 'role'] as LockReason[]) {
    const hit = pages.find((x) => x.reason === r);
    if (hit) return { reason: r, label: hit.p.label, path: target };
  }
  return null;
}
