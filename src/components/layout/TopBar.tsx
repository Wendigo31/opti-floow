import { ThemeModeSwitch } from '@/components/ThemeModeSwitch';
import React, { useEffect, useState } from 'react';
import { Calendar, Crown, Star, Sparkles, Clock, Building2, User, LogOut, Briefcase, RefreshCw, Settings, Users, Home, ArrowLeft } from 'lucide-react';
import { historyDepth } from './HistoryBridge';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { format } from 'date-fns';

import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';

import { useLicense } from '@/hooks/useLicense';
import { isTauri } from '@/hooks/useTauri';
import { clearDesktopCacheAndReload } from '@/utils/desktopCache';

import { useTeam } from '@/hooks/useTeam';
import { MobileNav } from './MobileNav';
import { useIsMobile } from '@/hooks/use-mobile';
import { CloudStatus } from '@/components/cloud/CloudStatus';
import { NAV_CATEGORIES } from '@/config/appNavigation';
import { NotificationCenter } from '@/components/layout/NotificationCenter';
import { t } from '@/lib/i18n';
import { dfLocale } from '@/lib/dateFnsLocale';

interface TopBarProps {
  /** Classe Tailwind `left-*` : calculée par MainLayout à partir du même état
   * (sidebar visible ou non, repliée ou non) que la marge du contenu, pour que
   * la barre du haut reste toujours alignée avec la barre latérale. */
  leftOffsetClass: string;
}

// Les 3 forfaits, identiques dans OptiFlow, OptiFret et OptiXpress.
const planConfig: Record<string, { label: string; icon: React.ElementType; color: string }> = {
  start: { label: t("Essentiel"), icon: Star, color: 'bg-sky-500/15 text-sky-600 border-sky-500/30' },
  pro: { label: t("Pro"), icon: Sparkles, color: 'bg-primary/15 text-primary border-primary/30' },
  enterprise: { label: t("Entreprise"), icon: Crown, color: 'bg-amber-500/15 text-amber-600 border-amber-500/30' },
};

// Role configuration for display
const roleConfig: Record<string, { label: string; icon: React.ElementType; color: string }> = {
  direction: { label: t("Direction"), icon: Crown, color: 'bg-amber-500/20 text-amber-600 border-amber-500/30' },
  exploitation: { label: t("Exploitation"), icon: Briefcase, color: 'bg-blue-500/20 text-blue-600 border-blue-500/30' },
  comptabilite: { label: t("Comptabilité"), icon: Building2, color: 'bg-orange-500/20 text-orange-600 border-orange-500/30' },
  rh: { label: t("RH"), icon: Users, color: 'bg-emerald-500/20 text-emerald-600 border-emerald-500/30' },
};

const pageLabel = (path: string) => {
  if (path === '/') return 'Accueil';
  if (path === '/settings') return t("Paramètres");
  for (const c of NAV_CATEGORIES) for (const p of c.pages) if (p.to === path) return p.label;
  return '';
};

export function TopBar({ leftOffsetClass }: TopBarProps) {
  const { pathname, key: locationKey } = useLocation();
  const navigate = useNavigate();
  const { licenseData, clearLicense, hasFeature } = useLicense();
  const [currentTime, setCurrentTime] = useState(new Date());
  const { currentUserRole, currentUserInfo } = useTeam();
  const isMobile = useIsMobile();


  // Normalize role for display - seule la source serveur (company_users, via
  // useTeam) fait foi : un repli sur licenseData.userRole (mis en cache dans
  // localStorage) afficherait un badge de rôle faux si cette clé est modifiée
  // à la main (même motif que les 8 autres fichiers corrigés le 24/10).
  const getNormalizedRole = (): string | null => {
    const role = currentUserRole;
    if (!role) return null;
    switch (role.toLowerCase()) {
      case 'direction':
      case 'owner':
        return 'direction';
      case 'comptabilite':
        return 'comptabilite';
      case 'rh':
        return 'rh';
      case 'exploitation':
      case 'admin':
        return 'exploitation';
      case 'membre':
      case 'member':
      default:
        return 'exploitation';
    }
  };

  const normalizedRole = getNormalizedRole();
  const roleInfo = normalizedRole ? roleConfig[normalizedRole] : null;

  // Update time every minute
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 60000);
    return () => clearInterval(timer);
  }, []);

  // Forfait inconnu (pas encore reçu) : pas de badge plutôt qu'un faux « Pro ».
  const plan = planConfig[licenseData?.planName ?? ''] ?? null;
  const PlanIcon = plan?.icon;

  // User display name - prioritize user-specific info from company_users over license owner info
  const userName = currentUserInfo.displayName 
    || (currentUserInfo.email ? currentUserInfo.email.split('@')[0] : null)
    || (licenseData?.firstName && licenseData?.lastName 
      ? `${licenseData.firstName} ${licenseData.lastName}`
      : licenseData?.firstName || licenseData?.lastName || null);

  return (
    <>
      <div className={`fixed top-0 right-0 h-14 z-40 bg-background/80 backdrop-blur-md border-b border-border transition-all duration-300 ${leftOffsetClass}`}>
        <div className="flex items-center justify-between h-full px-4 lg:px-6">
          {/* Left side - Mobile menu + Time + User info */}
          <div className="flex items-center gap-2 md:gap-4">
            {/* Mobile Navigation */}
            {isMobile && <MobileNav />}
            {/* Current time */}
            <div className="hidden sm:flex items-center gap-2 text-sm text-muted-foreground bg-muted/50 px-3 py-1.5 rounded-full">
              <Clock className="w-3.5 h-3.5" />
              <span className="font-medium">{format(currentTime, 'HH:mm')}</span>
            </div>
            
            {/* User name */}
            {userName && (
              <div className="hidden sm:flex items-center gap-2 text-sm text-muted-foreground">
                <User className="w-3.5 h-3.5" />
                <span>{userName}</span>
              </div>
            )}
            
            {/* Company name */}
            {licenseData?.companyName && (
              <div className="hidden md:flex items-center gap-2 text-sm text-foreground font-medium">
                <Building2 className="w-3.5 h-3.5 text-primary" />
                <span>{licenseData.companyName}</span>
              </div>
            )}

          </div>

          {/* Right side - Actions */}
          {/* Sur téléphone, icônes un peu plus petites pour que la déconnexion reste visible. */}
          <div className="flex min-w-0 items-center gap-0.5 sm:gap-2 md:gap-3 max-sm:[&_.h-10]:h-8 max-sm:[&_.h-10]:w-8">
            {/* Cloud : synchronisation, hors ligne, collègues connectés (identique dans les 3 logiciels) */}
            <CloudStatus pageLabel={pageLabel} onReconnect={clearLicense} />

            {/* Notification Center */}
            <NotificationCenter />

            {/* Role Badge */}
            {roleInfo && (
              <Badge variant="outline" className={`hidden md:flex items-center gap-1.5 px-3 py-1 ${roleInfo.color}`}>
                <roleInfo.icon className="w-3.5 h-3.5" />
                <span className="font-medium">{roleInfo.label}</span>
              </Badge>
            )}

            {/* Plan Badge */}
            {plan && PlanIcon && (
              <Badge variant="outline" className={`hidden sm:flex items-center gap-1.5 px-3 py-1 ${plan.color}`}>
                <PlanIcon className="w-3.5 h-3.5" />
                <span className="font-medium">{plan.label}</span>
              </Badge>
            )}

            {/* Date */}
            <div className="hidden xl:flex items-center gap-2 text-sm text-muted-foreground bg-muted/50 px-3 py-1.5 rounded-full">
              <Calendar className="w-3.5 h-3.5" />
              <span className="capitalize">{format(currentTime, 'EEEE d MMMM', { locale: dfLocale() })}</span>
            </div>


            {/* Thème jour / nuit : Automatique, Clair ou Sombre */}
            <ThemeModeSwitch />

            {/* Retour à la page précédente (le navigateur garde la même adresse, voir HistoryBridge) */}
            {locationKey !== 'default' && (
              <Button
                variant="ghost"
                size="icon"
                className="rounded-full"
                title={t("Retour")}
                aria-label={t("Retour à la page précédente")}
                onClick={() => (historyDepth() > 0 ? window.history.back() : navigate(-1))}
              >
                <ArrowLeft className="h-4 w-4" />
              </Button>
            )}

            {/* Retour à l'accueil depuis n'importe quelle page (Paramètres compris) — fix nov. 2026 */}
            {pathname !== '/' && (
              <Button variant="ghost" size="icon" className="rounded-full" title={t("Accueil")} asChild>
                <Link to="/" aria-label={t("Retour à l'accueil")}>
                  <Home className="h-4 w-4" />
                </Link>
              </Button>
            )}

            {/* Paramètres (hors des 5 catégories métier) */}
            {hasFeature('page_settings') && (
              <Button
                variant="ghost"
                size="icon"
                className="rounded-full"
                title={t("Paramètres")}
                asChild
              >
                <Link to="/settings" aria-label={t("Paramètres")}>
                  <Settings className="h-4 w-4" />
                </Link>
              </Button>
            )}

            {/* Desktop: Clear cache / Force reload */}
            {isTauri() && (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button
                    variant="outline"
                    size="icon"
                    className="rounded-full"
                    title={t("Vider le cache / Forcer rechargement")}
                  >
                    <RefreshCw className="h-4 w-4" />
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>{t("Vider le cache et relancer ?")}</AlertDialogTitle>
                    <AlertDialogDescription>
                      {t("Cela supprimera les données en cache et forcera un rechargement complet de l'application.")}
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>{t("Annuler")}</AlertDialogCancel>
                    <AlertDialogAction onClick={clearDesktopCacheAndReload}>
                      {t("Confirmer")}
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}

            {/* Logout */}
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="rounded-full text-muted-foreground hover:text-destructive"
                  title={t("Déconnexion")}
                >
                  <LogOut className="h-4 w-4" />
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>{t("Déconnexion")}</AlertDialogTitle>
                  <AlertDialogDescription>
                    {t("Êtes-vous sûr de vouloir vous déconnecter ? Vous devrez entrer à nouveau votre licence.")}
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>{t("Annuler")}</AlertDialogCancel>
                  <AlertDialogAction onClick={() => clearLicense()} className="bg-destructive hover:bg-destructive/90">
                    {t("Se déconnecter")}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </div>
      </div>

      
    </>
  );
}
