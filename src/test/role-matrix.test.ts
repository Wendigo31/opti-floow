import { describe, it, expect } from 'vitest';
import matrix from '@/config/roleMatrix.json';
import { canAccessPath } from '@/config/appNavigation';
import type { TeamRole } from '@/types/team';

// Onglets d'OptiFlow correspondant à la liste commune des 3 logiciels
// (pas d'onglet « App conducteur » distinct dans OptiFlow).
const PATHS: Record<string, string> = {
  analyse: '/dashboard', vehicules: '/vehicles', conducteurs: '/drivers', clients: '/clients', factures: '/invoices',
  charges_fixes: '/charges', equipe: '/team', paie: '/payslips', penalites: '/penalties', expert_comptable: '/accountant',
  carburant: '/fuel', planning: '/planning',
};
const ctx = (role: TeamRole) => ({ role, isDirection: role === 'direction', hasFeature: () => true, canAccessUserFeature: () => true });

describe('liste commune des rôles (identique dans OptiFret, OptiFlow, OptiXpress)', () => {
  for (const [key, path] of Object.entries(PATHS)) {
    it(`${key} (${path})`, () => {
      const allowed = (matrix as Record<string, unknown>)[key] as string[];
      for (const role of ['exploitation', 'comptabilite', 'rh'] as TeamRole[]) {
        expect([role, canAccessPath(path, ctx(role) as never)]).toEqual([role, allowed.includes(role)]);
      }
      expect(canAccessPath(path, ctx('direction') as never)).toBe(true);
    });
  }
});
