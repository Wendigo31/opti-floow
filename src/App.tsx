import { useEffect, useMemo, Suspense, type ReactNode } from "react";
import { lazyPage, preloadAllPages } from "@/lib/lazyPage";
import { MfaPrompt } from '@/components/security/MfaPrompt';
import { BackendDownBanner } from '@/components/BackendDownBanner';
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Navigate, Routes, Route, useLocation } from "react-router-dom";
import { HistoryBridge } from "@/components/layout/HistoryBridge";
import { AppProvider } from "./context/AppContext";
import { LicenseProvider, useLicenseContext } from "./context/LicenseContext";
import { installCloudStatus } from "@/lib/cloudStatus";
import { bindLocalDataToCompany } from "@/lib/localDataScope";
import { CloudPresenceProvider } from "@/hooks/useCloudPresence";
import { supabase } from "@/integrations/supabase/client";
import { CloudDataProvider } from "./context/CloudDataContext";
import { MainLayout } from "./components/layout/MainLayout";
import { CompanyAccessGuard } from "./components/CompanyAccessGuard";

import { DataSyncProvider } from "./components/DataSyncProvider";
import { CloudSessionProvider } from "./components/CloudSessionProvider";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { PlanningImportProvider } from "./context/PlanningImportContext";
import { BackgroundImportIndicator } from "./components/planning/BackgroundImportIndicator";
import { useLicense } from "./hooks/useLicense";
import { useSchemaSync } from "./hooks/useSchemaSync";
import { useRealtimeNotifications } from "./hooks/useRealtimeNotifications";
import { useDataPrefetch } from "./hooks/useDataPrefetch";
import { LogoLoader } from '@/components/LogoLoader';
import { t } from '@/lib/i18n';

// Lazy-loaded routes for code-splitting (reduces main bundle size)
const Index = lazyPage(() => import("./pages/Index"));
const CalculatorWithHistory = lazyPage(() => import("./pages/CalculatorWithHistory"));
const Itinerary = lazyPage(() => import("./pages/ItineraryAndLines"));
const Payslips = lazyPage(() => import("./pages/Payslips"));
const Penalties = lazyPage(() => import("./pages/Penalties"));
const Accountant = lazyPage(() => import("./pages/Accountant"));
const DriverActivity = lazyPage(() => import("./pages/DriverActivity"));
const Tachograph = lazyPage(() => import("./pages/Tachograph"));
const FuelCards = lazyPage(() => import("./pages/FuelCards"));
const AccountantPortal = lazyPage(() => import("./pages/AccountantPortal"));
const Drivers = lazyPage(() => import("./pages/Drivers"));
const Vehicles = lazyPage(() => import("./pages/Vehicles"));
const Charges = lazyPage(() => import("./pages/Charges"));
const Invoices = lazyPage(() => import("./pages/Invoices"));
const Pallets = lazyPage(() => import("./pages/Pallets"));
const Clients = lazyPage(() => import("./pages/Clients"));
const Dashboard = lazyPage(() => import("./pages/Dashboard"));
const Forecast = lazyPage(() => import("./pages/Forecast"));
const Activation = lazyPage(() => import("./pages/Activation"));
const NotFound = lazyPage(() => import("./pages/NotFound"));
const AIAnalysis = lazyPage(() => import("./pages/AIAnalysis"));
const VehicleReports = lazyPage(() => import("./pages/VehicleReports"));
const Downtimes = lazyPage(() => import("./pages/Downtimes"));
const Tours = lazyPage(() => import("./pages/Tours"));
const Tenders = lazyPage(() => import("./pages/Tenders"));
const Settings = lazyPage(() => import("./pages/Settings"));
const MyRestrictions = lazyPage(() => import("./pages/MyRestrictions"));
const Team = lazyPage(() => import("./pages/Team"));
const Install = lazyPage(() => import("./pages/Install"));
const Planning = lazyPage(() => import("./pages/Planning"));
const Presentation = lazyPage(() => import("./pages/Presentation"));
const CategoryWorkspace = lazyPage(() => import("./pages/CategoryWorkspace"));
const AcceptInvite = lazyPage(() => import("./pages/AcceptInvite"));
const AcceptQuote = lazyPage(() => import("./pages/AcceptQuote"));
const ClientStatement = lazyPage(() => import("./pages/ClientStatement"));
// Application conducteur (lien personnel, sans connexion).
const DriverDay = lazyPage(() => import("./pages/DriverApp"));
const queryClient = new QueryClient();
// Indicateur du cloud, hors ligne et session : identiques dans les 3 logiciels.
installCloudStatus(queryClient, supabase);

/** Collègues connectés en ce moment (présence du cloud de la société). */
function FlowPresence({ children }: { children: ReactNode }) {
  const { licenseId, userRole } = useLicenseContext();
  const { licenseData } = useLicense();
  const email = licenseData?.email ?? '';
  const name =
    [licenseData?.firstName, licenseData?.lastName].filter(Boolean).join(' ') || email.split('@')[0] || 'Utilisateur';
  const role = userRole ?? licenseData?.userRole ?? 'exploitation';
  // Données de l'appareil d'une autre société (ancien compte) : effacées.
  useEffect(() => {
    bindLocalDataToCompany(licenseId);
  }, [licenseId]);
  const me = useMemo(
    () => (licenseId && email ? { licenseId, email, name, role } : null),
    [licenseId, email, name, role],
  );
  return <CloudPresenceProvider me={me}>{children}</CloudPresenceProvider>;
}

// Composant wrapper pour le raccourci global et schema sync
function GlobalShortcuts({ children }: { children: React.ReactNode }) {
  useSchemaSync(); // Auto-sync schema on startup
  return <>{children}</>;
}

// Composant wrapper pour les notifications temps réel
function RealtimeNotificationsWrapper({ children }: { children: React.ReactNode }) {
  useRealtimeNotifications();
  useDataPrefetch(); // Prefetch all data in parallel on startup
  return <>{children}</>;
}

// Loading screen component - extracted to avoid hook issues
function LoadingScreen() {
  return (
    <LogoLoader app="flow" label={t("Vérification de la licence…")} />
  );
}

// Fallback shown while a lazy route chunk is loading
function RouteSuspenseFallback() {
  return (
    <LogoLoader app="flow" variant="inline" label={null} />
  );
}

// Main app content - only rendered when licensed
function LicensedAppContent() {
  return (
    <LicenseProvider>
      <CloudDataProvider>
        <DataSyncProvider>
          <CloudSessionProvider>
            <RealtimeNotificationsWrapper>
              <CompanyAccessGuard>
              <FlowPresence>
              <MainLayout>
                <Suspense fallback={<RouteSuspenseFallback />}>
                <Routes>
                  <Route path="/" element={<Index />} />
                  <Route path="/espace/:categoryId" element={<CategoryWorkspace />} />
                  <Route path="/calculator" element={<CalculatorWithHistory />} />
                  <Route path="/itinerary" element={<Itinerary />} />
                  <Route path="/dashboard" element={<Dashboard />} />
                  <Route path="/forecast" element={<Forecast />} />
                  <Route path="/history" element={<CalculatorWithHistory />} />
                  <Route path="/clients" element={<Clients />} />
                  <Route path="/drivers" element={<Drivers />} />
                  <Route path="/vehicles" element={<Vehicles />} />
                  <Route path="/charges" element={<Charges />} />
                  <Route path="/invoices" element={<Invoices />} />
                  <Route path="/pallets" element={<Pallets />} />
                  {/* Pricing page removed */}
                  
                  <Route path="/ai-analysis" element={<AIAnalysis />} />
                  <Route path="/line-montage" element={<Navigate to="/itinerary?vue=ligne" replace />} />
                  <Route path="/vehicle-reports" element={<VehicleReports />} />
                  <Route path="/downtimes" element={<Downtimes />} />
                  <Route path="/tours" element={<Tours />} />
                  <Route path="/tenders" element={<Tenders />} />
                  <Route path="/planning" element={<Planning />} />
                  <Route path="/settings" element={<Settings />} />
                  <Route path="/my-restrictions" element={<MyRestrictions />} />
                  <Route path="/team" element={<Team />} />
                  <Route path="/install" element={<Install />} />
                  <Route path="/payslips" element={<Payslips />} />
                  <Route path="/penalties" element={<Penalties />} />
                  <Route path="/accountant" element={<Accountant />} />
                  <Route path="/driver-activity" element={<DriverActivity />} />
                  <Route path="/tachograph" element={<Tachograph />} />
                  <Route path="/fuel" element={<FuelCards />} />
                  <Route path="*" element={<NotFound />} />
                </Routes>
                </Suspense>
              </MainLayout>
              </FlowPresence>
              </CompanyAccessGuard>
            </RealtimeNotificationsWrapper>
          </CloudSessionProvider>
        </DataSyncProvider>
      </CloudDataProvider>
    </LicenseProvider>
  );
}

function AppRoutes() {
  const { isLicensed, isLoading } = useLicense();
  const location = useLocation();

  const isPresentationRoute = location.pathname === '/presentation';
  // Route d'activation d'invitation : accessible avant toute licence (la
  // personne invitée n'en a jamais saisi une elle-même), donc en dehors du
  // garde isLicensed ci-dessous, comme /presentation.
  const isAcceptInviteRoute = location.pathname === '/accept-invite';
  // Lien public d'acceptation de devis (client, sans compte) : même tier
  // que /accept-invite, en dehors du garde isLicensed ci-dessous.
  const isAcceptQuoteRoute = location.pathname === '/accepter-devis';
  // Relevé mensuel à valider par le client (lien public, sans compte).
  const isStatementRoute = location.pathname === '/releve';
  // Application conducteur : lien personnel /conducteur?token=..., sans licence.
  const isDriverRoute = location.pathname === '/conducteur';
  // Espace expert-comptable : lien personnel /espace-comptable#t=..., sans licence.
  const isAccountantRoute = location.pathname === '/espace-comptable';

  return (
    <AppProvider>
      {isPresentationRoute ? (
        <Suspense fallback={<RouteSuspenseFallback />}>
          <Presentation />
        </Suspense>
      ) : isAcceptInviteRoute ? (
        <Suspense fallback={<RouteSuspenseFallback />}>
          <AcceptInvite />
        </Suspense>
      ) : isAcceptQuoteRoute ? (
        <Suspense fallback={<RouteSuspenseFallback />}>
          <AcceptQuote />
        </Suspense>
      ) : isStatementRoute ? (
        <Suspense fallback={<RouteSuspenseFallback />}>
          <ClientStatement />
        </Suspense>
      ) : isAccountantRoute ? (
        <Suspense fallback={<RouteSuspenseFallback />}>
          <AccountantPortal />
        </Suspense>
      ) : isDriverRoute ? (
        <Suspense fallback={<RouteSuspenseFallback />}>
          <DriverDay />
        </Suspense>
      ) : isLoading ? (
        <LoadingScreen />
      ) : !isLicensed ? (
        <Suspense fallback={<RouteSuspenseFallback />}>
          <Activation />
        </Suspense>
      ) : (
        <LicensedAppContent />
      )}
    </AppProvider>
  );
}

function AppContent() {
  // Detect presentation/accept-invite/accepter-devis routes from actual browser
  // URL for MemoryRouter. accept-invite et accepter-devis gardent aussi la query
  // string (?lc=... / ?token=...), lue par useSearchParams() dans leurs pages
  // respectives.
  const { pathname, search } = window.location;
  const initialEntry =
    pathname === '/presentation' ? '/presentation' :
    pathname === '/accept-invite' ? `/accept-invite${search}` :
    pathname === '/accepter-devis' ? `/accepter-devis${search}` :
    pathname === '/releve' ? `/releve${search}` :
    pathname === '/conducteur' ? `/conducteur${search}` :
    pathname === '/espace-comptable' ? '/espace-comptable' :
    '/';

  return (
    <MemoryRouter initialEntries={[initialEntry]} useTransitions={false}>
      <HistoryBridge />
      <GlobalShortcuts>
        <AppRoutes />
      </GlobalShortcuts>
    </MemoryRouter>
  );
}

const App = () => (
  <ErrorBoundary>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <PlanningImportProvider>
          <Toaster />
          <Sonner />
          <MfaPrompt />
          <BackendDownBanner />
          <AppContent />
          <BackgroundImportIndicator />
        </PlanningImportProvider>
      </TooltipProvider>
    </QueryClientProvider>
  </ErrorBoundary>
);

// Toutes les pages sont préchargées en arrière-plan : un clic sur un onglet affiche la page tout de suite.
preloadAllPages();

export default App;
