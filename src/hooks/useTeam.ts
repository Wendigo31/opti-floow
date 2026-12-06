import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { CompanyUser, TeamRole, TeamMember } from '@/types/team';
import { MAX_USERS_PER_PLAN } from '@/types/team';
import type { PlanType } from '@/hooks/useLicense';
import { useLicense } from '@/hooks/useLicense';
import { useLicenseContext } from '@/context/LicenseContext';
import { t } from '@/lib/i18n';

// Current user info for session isolation
interface CurrentUserInfo {
  displayName: string | null;
  email: string | null;
  userId: string | null;
}

interface UseTeamReturn {
  members: TeamMember[];
  currentUserRole: TeamRole | null;
  currentUserInfo: CurrentUserInfo;
  isOwner: boolean;
  isAdmin: boolean;
  isDirection: boolean;
  isRH: boolean;
  canManageTeam: boolean;
  /** Direction ET RH peuvent créer de nouveaux accès (inviter) — seule la
   * Direction peut ensuite changer un rôle ou retirer un accès (canManageTeam). */
  canInviteMembers: boolean;
  maxUsers: number;
  currentUserCount: number;
  canAddMore: boolean;
  isLoading: boolean;
  error: string | null;
  licenseId: string | null;
  licensePlanType: PlanType;
  addMember: (email: string, role: TeamRole, displayName?: string) => Promise<{ success: boolean; error?: string }>;
  updateMemberRole: (memberId: string, role: TeamRole) => Promise<{ success: boolean; error?: string }>;
  removeMember: (memberId: string) => Promise<{ success: boolean; error?: string }>;
  refreshTeam: () => Promise<void>;
}

export function useTeam(): UseTeamReturn {
  const { planType: validatedPlanType, isLoading: isLicenseLoading } = useLicense();
  const { licenseId: contextLicenseId, authUserId, userRole: contextUserRole, isLoading: isContextLoading } = useLicenseContext();

  const [members, setMembers] = useState<TeamMember[]>([]);
  const [currentUserRole, setCurrentUserRole] = useState<TeamRole | null>(contextUserRole);
  const [currentUserInfo, setCurrentUserInfo] = useState<CurrentUserInfo>({
    displayName: null,
    email: null,
    userId: null,
  });
  const [licenseId, setLicenseId] = useState<string | null>(contextLicenseId);
  const [isTeamLoading, setIsTeamLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const licensePlanType: PlanType = 'optiflow';
  const licenseMaxUsers = MAX_USERS_PER_PLAN[licensePlanType] ?? 999;

  // Only consider team loading, license loading shouldn't block team page
  // If license context is done loading and there's no authUserId, stop loading
  const isLoading = isTeamLoading;

  const maxUsers = licenseMaxUsers;
  const currentUserCount = members.filter(m => m.is_active).length;
  const canAddMore = currentUserCount < maxUsers;

  // Use context role as primary source, fallback to fetched role
  // Titulaire de licence sans équipe déclarée = Direction (aligné sur license_has_members côté serveur).
  const isSoleOwner = !isTeamLoading && !!licenseId && members.length === 0;
  const effectiveRole = currentUserRole || contextUserRole || (isSoleOwner ? 'direction' : null);
  const isOwner = effectiveRole === 'direction';
  const isAdmin = effectiveRole === 'direction';
  const isDirection = effectiveRole === 'direction';
  const isRH = effectiveRole === 'rh';
  const hasMultiUsers = true;
  const canManageTeam = isDirection && hasMultiUsers;
  const canInviteMembers = (isDirection || isRH) && hasMultiUsers;

  // Sync with context when it becomes available
  useEffect(() => {
    if (contextUserRole && !currentUserRole) {
      setCurrentUserRole(contextUserRole);
    }
    if (contextLicenseId && !licenseId) {
      setLicenseId(contextLicenseId);
    }
  }, [contextUserRole, contextLicenseId, currentUserRole, licenseId]);

  // Safety: if license context finished loading but no authUserId, stop team loading
  useEffect(() => {
    if (!isContextLoading && !authUserId && isTeamLoading) {
      setIsTeamLoading(false);
    }
  }, [isContextLoading, authUserId, isTeamLoading]);

  // Fetch team data
  const fetchTeam = useCallback(async (): Promise<void> => {
    // Wait for context to be ready
    if (!authUserId) {
      setIsTeamLoading(false);
      return;
    }

    try {
      setIsTeamLoading(true);
      setError(null);

      // Fetch current user entry
      const { data: currentUserEntry, error: userEntryError } = await supabase
        .from('company_users')
        .select('license_id, role, display_name, email')
        .eq('user_id', authUserId)
        .eq('is_active', true)
        .maybeSingle();

      if (userEntryError) {
        console.error('Error fetching user entry:', userEntryError);
      }

      if (!currentUserEntry?.license_id) {
        setCurrentUserRole(null);
        setCurrentUserInfo({ displayName: null, email: null, userId: authUserId });
        setLicenseId(null);
        setIsTeamLoading(false);
        return;
      }

      const currentLicenseId = currentUserEntry.license_id;
      setLicenseId(currentLicenseId);
      setCurrentUserRole(currentUserEntry.role as TeamRole);
      setCurrentUserInfo({
        displayName: currentUserEntry.display_name || null,
        email: currentUserEntry.email || null,
        userId: authUserId,
      });

      // Now fetch all team members for the license
      const { data: companyUsers, error: usersError } = await supabase
        .from('company_users')
        .select('*')
        .eq('license_id', currentLicenseId)
        .order('created_at', { ascending: true });

      if (usersError) {
        console.error('Error fetching team members:', usersError);
        setError(t("Erreur lors du chargement de l'équipe"));
      } else {
        const teamMembers: TeamMember[] = (companyUsers || []).map(cu => ({
          ...cu,
          role: cu.role as TeamRole,
          isCurrentUser: cu.user_id === authUserId,
        }));
        setMembers(teamMembers);
      }
    } catch (e) {
      console.error('Error in fetchTeam:', e);
      setError('Erreur inattendue');
    } finally {
      setIsTeamLoading(false);
    }
  }, [authUserId]);

  useEffect(() => {
    if (authUserId) {
      fetchTeam();
    }
  }, [authUserId, fetchTeam]);

  // Invite un membre par email (edge function invite-teammate) : crée son
  // compte Supabase Auth et lui envoie un lien d'activation à usage unique
  // (src/pages/AcceptInvite.tsx), plutôt que d'insérer une ligne company_users
  // sans compte que la personne devait auparavant réclamer à la main avec le
  // code de licence partagé de la société.
  const addMember = useCallback(async (email: string, role: TeamRole, displayName?: string): Promise<{ success: boolean; error?: string }> => {
    if (!canInviteMembers) {
      return { success: false, error: t("Vous n'avez pas les permissions pour ajouter des membres") };
    }

    if (!canAddMore) {
      return { success: false, error: t("Limite de {0} utilisateur(s) atteinte pour votre forfait", maxUsers) };
    }

    // Direction et RH peuvent ajouter exploitation/comptabilite/rh, mais jamais un autre compte Direction
    if (role === 'direction') {
      return { success: false, error: t("Seul l'administrateur système peut créer un compte Direction") };
    }

    if (!licenseId) {
      return { success: false, error: t("Aucune licence trouvée") };
    }

    if (!authUserId) {
      return { success: false, error: t("Non authentifié") };
    }

    try {
      const { data, error } = await supabase.functions.invoke('invite-teammate', {
        body: {
          licenseId,
          email: email.toLowerCase(),
          role,
          displayName,
          origin: window.location.origin,
        },
      });

      // Correctif nov. 2026 : sur un refus (400/403/404), supabase-js pose
      // `error` et laisse `data` vide — le vrai motif (« déjà membre »,
      // « limite atteinte », « seule la Direction… ») est dans la réponse
      // HTTP (error.context). On le lit pour l'afficher au manager.
      if (error) {
        console.error('Error invoking invite-teammate:', error);
        let reason: string | undefined;
        const ctx = (error as { context?: unknown }).context;
        if (ctx && typeof (ctx as Response).json === 'function') {
          try {
            const body = await (ctx as Response).clone().json();
            if (body && typeof body.error === 'string') reason = body.error;
          } catch {
            /* réponse non JSON */
          }
        }
        return { success: false, error: reason || t("Erreur lors de l'invitation") };
      }
      if (!data?.success) {
        return { success: false, error: data?.error || t("Erreur lors de l'invitation") };
      }

      await fetchTeam();
      return { success: true };
    } catch (e) {
      console.error('Error in addMember:', e);
      return { success: false, error: 'Erreur inattendue' };
    }
  }, [authUserId, canInviteMembers, canAddMore, maxUsers, licenseId, fetchTeam]);

  const updateMemberRole = useCallback(async (memberId: string, role: TeamRole): Promise<{ success: boolean; error?: string }> => {
    if (!canManageTeam) {
      return { success: false, error: t("Vous n'avez pas les permissions") };
    }

    if (role === 'direction') {
      return { success: false, error: t("Impossible de définir comme Direction") };
    }

    try {
      const member = members.find(m => m.id === memberId);
      if (!member) {
        return { success: false, error: t("Membre non trouvé") };
      }

      if (member.role === 'direction') {
        return { success: false, error: t("Impossible de modifier le rôle de la Direction") };
      }

      const { error: updateError } = await supabase
        .from('company_users')
        .update({ role })
        .eq('id', memberId);

      if (updateError) {
        console.error('Error updating member role:', updateError);
        return { success: false, error: t("Erreur lors de la mise à jour") };
      }

      await fetchTeam();
      return { success: true };
    } catch (e) {
      console.error('Error in updateMemberRole:', e);
      return { success: false, error: 'Erreur inattendue' };
    }
  }, [canManageTeam, members, fetchTeam]);

  const removeMember = useCallback(async (memberId: string): Promise<{ success: boolean; error?: string }> => {
    if (!isOwner) {
      return { success: false, error: t("Seule la direction peut supprimer des membres") };
    }

    try {
      const member = members.find(m => m.id === memberId);
      if (!member) {
        return { success: false, error: t("Membre non trouvé") };
      }

      if (member.role === 'direction') {
        return { success: false, error: t("Impossible de supprimer la Direction") };
      }

      const { error: deleteError } = await supabase
        .from('company_users')
        .delete()
        .eq('id', memberId);

      if (deleteError) {
        console.error('Error removing member:', deleteError);
        return { success: false, error: t("Erreur lors de la suppression") };
      }

      await fetchTeam();
      return { success: true };
    } catch (e) {
      console.error('Error in removeMember:', e);
      return { success: false, error: 'Erreur inattendue' };
    }
  }, [isOwner, members, fetchTeam]);

  return {
    members,
    currentUserRole: effectiveRole,
    currentUserInfo,
    isOwner,
    isAdmin,
    isDirection,
    isRH,
    canManageTeam,
    canInviteMembers,
    maxUsers,
    currentUserCount,
    canAddMore,
    isLoading,
    error,
    licenseId,
    licensePlanType,
    addMember,
    updateMemberRole,
    removeMember,
    refreshTeam: fetchTeam,
  };
}
