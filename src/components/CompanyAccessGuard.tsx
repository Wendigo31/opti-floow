import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useLicense } from '@/hooks/useLicense';
import { useNavAccessContext } from '@/hooks/useVisibleNavigation';
import { canAccessPath, lockForPath } from '@/config/appNavigation';
import { LockedPage } from '@/components/permissions/LockedPage';
import { MainLayout } from '@/components/layout/MainLayout';
import { CompanyContactGate } from '@/components/CompanyContactGate';
import { CentralBanner } from '@/components/CentralBanner';
import { CompanyDocumentsBanner } from '@/components/CompanyDocuments';
import { ForcedPasswordChange } from '@/components/accounts/ForcedPasswordChange';
import { LogoLoader } from '@/components/LogoLoader';

/**
 * Même contrôle que dans OptiFret et OptiXpress :
 * 1. Première connexion : tant que la Direction n'a pas saisi le téléphone et
 *    l'email de la société, toute la société est bloquée ;
 * 2. Une page hors du rôle de l'utilisateur, ou désactivée pour la société
 *    depuis OptiCentral, affiche pourquoi (y compris par lien direct).
 */
export function CompanyAccessGuard({ children }: { children: ReactNode }) {
  const location = useLocation();
  const { licenseData, clearLicense, markPasswordChanged } = useLicense();
  const { ctx, access, licenseId, loading } = useNavAccessContext();

  if (licenseId && loading) {
    return (
      <LogoLoader app="flow" label="Connexion…" />
    );
  }

  // Mot de passe provisoire donné par la Direction / les RH : à remplacer d'abord.
  if (licenseData?.mustChangePassword) {
    return <ForcedPasswordChange name={licenseData.email} onDone={markPasswordChanged} onLogout={clearLicense} />;
  }

  if (licenseId && !access.contact_complete) {
    return (
      <>
        <CentralBanner licenseId={licenseId} />
        <CompanyContactGate
        licenseId={licenseId}
        companyName={access.company_name ?? licenseData?.companyName}
        isDirection={ctx.isDirection}
        code={licenseData?.code}
        userEmail={licenseData?.email}
        onLogout={clearLicense}
      />
      </>
    );
  }

  // Tant que le rôle n'est pas connu, on ne renvoie personne à tort.
  if ((ctx.role || ctx.isDirection) && !canAccessPath(location.pathname, ctx)) {
    // Onglet fermé : on dit pourquoi (forfait, fonction, rôle, retrait par la direction),
    // comme OptiFret et OptiXpress, plutôt que de renvoyer en silence à l'accueil.
    const lock = lockForPath(location.pathname, ctx);
    if (!lock) return <Navigate to="/" replace />;
    return (
      <MainLayout>
        <LockedPage reason={lock.reason} label={lock.label} path={lock.path} />
      </MainLayout>
    );
  }

  return (
    <>
      <CentralBanner licenseId={licenseId} />
      <CompanyDocumentsBanner licenseId={licenseId} />
      {children}
    </>
  );
}
