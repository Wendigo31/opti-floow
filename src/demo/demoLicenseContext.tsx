/** Contexte licence de simulation : société vide, rôle choisi par ?role=… */
import type { ReactNode } from "react";
import type { TeamRole } from "@/types/team";
import { demoRole } from "./demoRole";
export function LicenseProvider({ children }: { children: ReactNode }) { return <>{children}</>; }
export function useLicenseContext() {
  return { licenseId: "lic-demo", authUserId: `u-${demoRole()}`, userRole: demoRole() as TeamRole, isLoading: false, refreshLicenseId: async () => "lic-demo" };
}
export async function getLicenseId() { return "lic-demo"; }
export function clearLicenseCache() {}
