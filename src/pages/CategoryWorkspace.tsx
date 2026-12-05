import { lazy, Suspense, type ComponentType, type LazyExoticComponent } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { useVisibleNavigation } from '@/hooks/useVisibleNavigation';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { getPageTabs } from '@/config/appNavigation';

// Pages existantes, affichées en onglets dans l'espace de leur catégorie.
const PAGE_COMPONENTS: Record<string, LazyExoticComponent<ComponentType>> = {
  '/planning': lazy(() => import('./Planning')),
  '/tours': lazy(() => import('./Tours')),
  '/invoices': lazy(() => import('./Invoices')),
  '/pallets': lazy(() => import('./Pallets')),
  '/clients': lazy(() => import('./Clients')),
  '/vehicles': lazy(() => import('./Vehicles')),
  '/fuel': lazy(() => import('./FuelCards')),
  '/itinerary': lazy(() => import('./ItineraryAndLines')),
  '/ai-analysis': lazy(() => import('./AIAnalysis')),
  '/charges': lazy(() => import('./Charges')),
  '/drivers': lazy(() => import('./Drivers')),
  '/team': lazy(() => import('./Team')),
  '/calculator': lazy(() => import('./CalculatorWithHistory')),
  '/dashboard': lazy(() => import('./Dashboard')),
  '/forecast': lazy(() => import('./Forecast')),
  '/vehicle-reports': lazy(() => import('./VehicleReports')),
  '/downtimes': lazy(() => import('./Downtimes')),
  '/settings': lazy(() => import('./Settings')),
  '/my-restrictions': lazy(() => import('./MyRestrictions')),
  '/history': lazy(() => import('./TripHistory')),
  '/tenders': lazy(() => import('./Tenders')),
  '/install': lazy(() => import('./Install')),
  '/payslips': lazy(() => import('./Payslips')),
  '/penalties': lazy(() => import('./Penalties')),
  '/accountant': lazy(() => import('./Accountant')),
  '/driver-activity': lazy(() => import('./DriverActivity')),
  '/tachograph': lazy(() => import('./Tachograph')),
};

export default function CategoryWorkspace() {
  const { categoryId } = useParams();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const categories = useVisibleNavigation();
  const category = categories.find((c) => c.id === categoryId);

  if (!category) {
    return (
      <div className="flex flex-col items-center gap-4 py-20 text-center">
        <p className="text-muted-foreground">{t("Cette catégorie n'est pas accessible pour votre compte.")}</p>
        <Button variant="outline" onClick={() => navigate('/')}>{t("Retour à l'accueil")}</Button>
      </div>
    );
  }

  const requested = params.get('tab');
  const active = category.pages.some((p) => p.to === requested) ? requested! : category.pages[0].to;
  const groupTabs = getPageTabs(category, category.pages, active);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => navigate('/')} aria-label={t("Retour à l'accueil")}>
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/15 text-primary">
          <category.icon className="h-5 w-5" />
        </div>
        <h1 className="text-2xl font-semibold text-foreground">{category.label}</h1>
      </div>

      {/* Onglets des pages regroupées sous une même entrée du menu (menus allégés, déc. 2026) ;
          le reste de la navigation se fait depuis la barre latérale. */}
      {groupTabs.length > 1 && (
        <nav className="flex gap-1 overflow-x-auto border-b border-border" aria-label={category.label}>
          {groupTabs.map((p) => {
            const on = p.to === active;
            return (
              <button
                key={p.to}
                type="button"
                onClick={() => setParams({ tab: p.to })}
                aria-current={on ? 'page' : undefined}
                className={cn(
                  '-mb-px flex items-center gap-2 whitespace-nowrap border-b-2 px-3 py-2 text-sm transition-colors',
                  on ? 'border-primary font-semibold text-primary' : 'border-transparent text-muted-foreground hover:text-foreground',
                )}
              >
                <p.icon className="h-4 w-4" />
                {p.label}
              </button>
            );
          })}
        </nav>
      )}
      <Tabs value={active} onValueChange={(v) => setParams({ tab: v }, { replace: true })}>
        {category.pages.map((page) => {
          const PageComponent = PAGE_COMPONENTS[page.to];
          return (
            <TabsContent key={page.to} value={page.to} className="mt-4">
              {page.to === active && PageComponent && (
                <Suspense fallback={<div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>}>
                  <PageComponent />
                </Suspense>
              )}
            </TabsContent>
          );
        })}
      </Tabs>
    </div>
  );
}
