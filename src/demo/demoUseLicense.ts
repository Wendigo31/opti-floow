/** Licence de simulation : forfait Entreprise, toutes les fonctions ouvertes. */
export * from "@/hooks/useLicense.real";
import { demoRole } from "./demoRole";
const ok = async () => ({ success: true });
export function useLicense() {
  return {
    isLicensed: true, isLoading: false, isOffline: false, planType: "optiflow" as const,
    licenseData: { code: "DEMO", email: `${demoRole()}@demo.fr`, activatedAt: new Date().toISOString(), planType: "optiflow" as const,
      companyName: "Nouvelle Société Test", userRole: demoRole(), planName: "enterprise", authMode: "password" as const, mustChangePassword: false,
      showUserInfo: true, showCompanyInfo: true, showAddressInfo: true, showLicenseInfo: true },
    validateLicense: ok, loginWithPassword: ok, markPasswordChanged: () => {}, clearLicense: () => {}, refreshLicense: ok,
    hasFeature: () => true, getFeatureValue: () => undefined,
  };
}
