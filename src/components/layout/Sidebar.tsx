import { NavLink, useLocation, useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Lock, EyeOff } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useLicense } from '@/hooks/useLicense';
import { useTeam } from '@/hooks/useTeam';
import { useUserFeatureOverrides } from '@/hooks/useUserFeatureOverrides';
import { useSidebarContext } from '@/context/SidebarContext';
import optiflowLogo from '@/assets/optiflow-logo.svg';
import { SupportButton } from '@/components/support/SupportButton';
import { useLicenseContext } from '@/context/LicenseContext';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { useNavAccessContext } from '@/hooks/useVisibleNavigation';
import { NAV_CATEGORIES, canSeeNavPageIn, canSeeNavCategory, getCategoryIdForPath, getMenuEntries } from '@/config/appNavigation';
import { t } from '@/lib/i18n';

// Feature labels for the "restricted features" tooltip
const FEATURE_LABELS: Record<string, string> = {
  basic_calculator: t("Calcul de rentabilité"),
  itinerary_planning: t("Planification itinéraire"),
  dashboard_basic: t("Tableau de bord simplifié"),
  dashboard_analytics: t("Tableau de bord analytique"),
  forecast: t("Prévisionnel"),
  trip_history: t("Historique des trajets"),
  multi_drivers: 'Multi-chauffeurs',
  cost_analysis: t("Analyse détaillée des coûts"),
  ai_optimization: 'Optimisation IA',
  ai_pdf_analysis: t("Analyse IA des PDF"),
  multi_agency: 'Multi-agences',
  multi_users: 'Multi-utilisateurs',
  page_dashboard: t("Tableau de bord"),
  page_calculator: 'Calculateur',
  page_itinerary: t("Itinéraire"),
  page_tours: t("Tournées"),
  page_clients: t("Clients"),
  page_vehicles: t("Véhicules"),
  page_drivers: 'Conducteurs',
  page_charges: t("Charges"),
  page_forecast: t("Prévisionnel"),
  page_ai_analysis: 'Analyse IA',
  btn_export_pdf: 'Export PDF',
  btn_export_excel: 'Export Excel',
  btn_ai_optimize: 'Optimisation IA',
};

export function Sidebar() {
  const { collapsed, toggleSidebar } = useSidebarContext();
  const { licenseId } = useLicenseContext();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { hasFeature, licenseData } = useLicense();
  // Seule la source serveur (company_users, via useTeam) fait foi pour le rôle :
  // un repli sur licenseData.userRole (mis en cache dans localStorage) serait
  // modifiable à la main par n'importe quel utilisateur et contournerait les
  // restrictions d'accès par espace.
  const { isDirection, currentUserRole: role } = useTeam();
  const { canAccess: canAccessUserFeature } = useUserFeatureOverrides();

  // Get restricted features (user-specific overrides that are disabled)
  const restrictedFeatures = licenseData?.userFeatureOverrides?.filter(o => !o.enabled) || [];
  const restrictedFeaturesCount = restrictedFeatures.length;

  const getRestrictedFeatureLabels = () => {
    return restrictedFeatures.map(o =>
      FEATURE_LABELS[o.feature_key] || o.feature_key.replace(/_/g, ' ')
    );
  };

  // Onglets masqués depuis OptiCentral compris (ils restaient affichés ici).
  const { ctx: accessCtx } = useNavAccessContext();

  // La barre latérale n'apparaît que dans un espace (catégorie) sélectionné,
  // et uniquement si ce rôle y a accès — elle disparaît sur l'accueil, les
  // pages transversales, et pour un espace réservé à un autre rôle.
  const activeCategoryId = getCategoryIdForPath(location.pathname);
  const rawActiveCategory = activeCategoryId
    ? NAV_CATEGORIES.find((c) => c.id === activeCategoryId)
    : null;
  const activeCategory = rawActiveCategory && canSeeNavCategory(rawActiveCategory, accessCtx)
    ? rawActiveCategory
    : null;
  const visiblePages = activeCategory
    ? activeCategory.pages.filter((page) => canSeeNavPageIn(activeCategory, page, accessCtx))
    : [];

  // Onglet actif : paramètre ?tab= dans un espace, sinon la route directe.
  const isWorkspace = location.pathname.startsWith('/espace/');
  const activePageTo = isWorkspace ? searchParams.get('tab') : location.pathname;

  if (!activeCategory || visiblePages.length === 0) return null;

  return (
    <aside
      className={cn(
        "fixed left-0 top-0 h-screen bg-sidebar border-r border-sidebar-border flex flex-col transition-all duration-300 z-50 no-print",
        collapsed ? "w-20" : "w-64"
      )}
    >
      {/* Logo */}
      <div className="p-6 border-b border-sidebar-border">
        <NavLink to="/" className="flex items-center gap-3 hover:opacity-80 transition-opacity">
          <img
            src={optiflowLogo}
            alt={t("OptiFlow")}
            className="w-10 h-10 object-contain"
          />
          {!collapsed && (
            <div className="animate-fade-in">
              <h1 className="font-bold text-lg text-foreground">{t("OptiFlow")}</h1>
              <span className="text-xs text-muted-foreground">{t("Pilotage de rentabilité")}</span>
            </div>
          )}
        </NavLink>
      </div>

      {/* Restricted Features Indicator */}
      {restrictedFeaturesCount > 0 && (
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <NavLink
                to="/my-restrictions"
                className={cn(
                  "block mx-4 mt-4 p-3 rounded-lg bg-destructive/10 border border-destructive/30 cursor-pointer hover:bg-destructive/20 transition-colors",
                  collapsed && "mx-2 p-2"
                )}
              >
                <div className="flex items-center gap-2">
                  <EyeOff className="w-4 h-4 text-destructive flex-shrink-0" />
                  {!collapsed && (
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-medium text-destructive truncate">
                        {restrictedFeaturesCount} restriction{restrictedFeaturesCount > 1 ? 's' : ''}
                      </p>
                      <p className="text-xs text-destructive/70 truncate">
                        {t("Cliquez pour voir")}
                      </p>
                    </div>
                  )}
                </div>
              </NavLink>
            </TooltipTrigger>
            <TooltipContent side="right" className="max-w-xs">
              <div className="space-y-2">
                <p className="font-medium text-sm">{t("Fonctionnalités restreintes")}</p>
                <ul className="text-xs space-y-1">
                  {getRestrictedFeatureLabels().map((label, i) => (
                    <li key={i} className="flex items-center gap-2">
                      <Lock className="w-3 h-3 text-destructive" />
                      <span>{label}</span>
                    </li>
                  ))}
                </ul>
                <p className="text-xs text-muted-foreground pt-1 border-t border-border">
                  {t("Cliquez pour demander un accès")}
                </p>
              </div>
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      )}

      {/* Navigation : uniquement les onglets de l'espace sélectionné */}
      <nav className="flex-1 p-3 space-y-4 overflow-y-auto">
        <div className="space-y-1">
          {!collapsed && (
            <p className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-sidebar-foreground/50 flex items-center gap-1.5">
              <activeCategory.icon className="w-3 h-3" />
              {activeCategory.label}
            </p>
          )}
          {getMenuEntries(activeCategory, visiblePages).map(({ page, members }) => {
            // Une entrée peut regrouper plusieurs pages (onglets en haut de la page).
            const isActive = members.some((m) => m.to === activePageTo);
            return (
              <NavLink
                key={page.to}
                to={`/espace/${activeCategory.id}?tab=${page.to}`}
                className={cn(
                  "nav-item",
                  isActive && "active"
                )}
                title={page.label}
              >
                <page.icon className={cn("w-5 h-5 flex-shrink-0", isActive && "text-primary")} />
                {!collapsed && (
                  <span className="truncate flex-1">{page.label}</span>
                )}
              </NavLink>
            );
          })}
        </div>
      </nav>

      {/* Support : bug, question ou discussion avec un administrateur (identique dans les 3 logiciels) */}
      <div className="px-4 pt-3 border-t border-sidebar-border">
        <SupportButton licenseId={licenseId} app="optiflow" collapsed={collapsed} />
      </div>

      {/* Collapse Toggle */}
      <div className="p-4 pt-1">
        <button
          onClick={toggleSidebar}
          className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-muted-foreground hover:bg-sidebar-accent hover:text-foreground transition-colors"
        >
          {collapsed ? (
            <ChevronRight className="w-5 h-5" />
          ) : (
            <>
              <ChevronLeft className="w-5 h-5" />
              <span>{t("Réduire")}</span>
            </>
          )}
        </button>
      </div>
    </aside>
  );
}
