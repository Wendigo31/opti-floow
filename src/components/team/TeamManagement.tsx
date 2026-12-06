import { useState } from 'react';
import { useTeam } from '@/hooks/useTeam';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { useToast } from '@/hooks/use-toast';
import {
  Users,
  UserPlus,
  Crown,
  Shield,
  User,
  Mail,
  Trash2,
  Loader2,
  AlertCircle,
  Building2,
  UsersRound,
} from 'lucide-react';
import { ROLE_LABELS, ROLE_DESCRIPTIONS, TeamRole } from '@/types/team';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { t } from '@/lib/i18n';

export function TeamManagement() {
  const { toast } = useToast();
  const {
    members,
    currentUserRole,
    isOwner,
    canManageTeam,
    canInviteMembers,
    maxUsers,
    currentUserCount,
    canAddMore,
    isLoading,
    error,
    licensePlanType,
    addMember,
    updateMemberRole,
    removeMember,
  } = useTeam();

  const [memberEmail, setMemberEmail] = useState('');
  const [memberDisplayName, setMemberDisplayName] = useState('');
  const [memberRole, setMemberRole] = useState<TeamRole>('exploitation');
  const [isAdding, setIsAdding] = useState(false);
  const [memberToRemove, setMemberToRemove] = useState<string | null>(null);

  const getRoleIcon = (role: TeamRole) => {
    switch (role) {
      case 'direction':
        return <Crown className="h-4 w-4 text-amber-500" />;
      case 'exploitation':
        return <Shield className="h-4 w-4 text-blue-500" />;
      case 'comptabilite':
        return <Building2 className="h-4 w-4 text-orange-500" />;
      case 'rh':
        return <UsersRound className="h-4 w-4 text-emerald-500" />;
      default:
        return <User className="h-4 w-4 text-muted-foreground" />;
    }
  };

  const getRoleBadgeVariant = (role: TeamRole) => {
    switch (role) {
      case 'direction':
        return 'default';
      case 'exploitation':
      case 'comptabilite':
      case 'rh':
        return 'secondary';
      default:
        return 'outline';
    }
  };

  const handleAddMember = async () => {
    if (!memberEmail.trim()) {
      toast({
        title: t("Email requis"),
        description: t("Veuillez entrer une adresse email"),
        variant: 'destructive',
      });
      return;
    }

    if (!memberDisplayName.trim()) {
      toast({
        title: t("Nom requis"),
        description: t("Veuillez entrer le nom et prénom de l'utilisateur"),
        variant: 'destructive',
      });
      return;
    }

    setIsAdding(true);
    const result = await addMember(memberEmail.trim(), memberRole, memberDisplayName.trim());
    setIsAdding(false);

    if (result.success) {
      toast({
        title: t("Membre ajouté"),
        description: t("{0} a été ajouté à l'équipe", memberDisplayName || memberEmail),
      });
      setMemberEmail('');
      setMemberDisplayName('');
      setMemberRole('exploitation');
    } else {
      toast({
        title: t("Erreur"),
        description: result.error,
        variant: 'destructive',
      });
    }
  };

  const handleRemoveMember = async () => {
    if (!memberToRemove) return;

    const result = await removeMember(memberToRemove);
    setMemberToRemove(null);

    if (result.success) {
      toast({
        title: t("Membre supprimé"),
        description: t("Le membre a été retiré de l'équipe"),
      });
    } else {
      toast({
        title: t("Erreur"),
        description: result.error,
        variant: 'destructive',
      });
    }
  };

  const handleRoleChange = async (memberId: string, newRole: TeamRole) => {
    const result = await updateMemberRole(memberId, newRole);

    if (result.success) {
      toast({
        title: t("Rôle mis à jour"),
        description: t("Le rôle du membre a été modifié"),
      });
    } else {
      toast({
        title: t("Erreur"),
        description: result.error,
        variant: 'destructive',
      });
    }
  };

  // Show loading FIRST before any plan-based decisions
  if (isLoading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </CardContent>
      </Card>
    );
  }

  if (error) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-12">
          <div className="text-center">
            <AlertCircle className="h-8 w-8 text-destructive mx-auto mb-2" />
            <p className="text-destructive">{error}</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  // Check if multi-users is available (AFTER loading is done)
  if (false) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="h-5 w-5" />
            {t("Gestion d'équipe")}
          </CardTitle>
          <CardDescription>
            {t("Ajoutez des collaborateurs et partagez vos données")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="text-center py-8">
            <Users className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
            <h3 className="text-lg font-medium mb-2">{t("Gestion d'équipe fermée")}</h3>
            <p className="text-muted-foreground mb-4">
              {t("La gestion d'équipe n'est pas ouverte pour votre société. Votre Direction peut la demander à OptiGroup depuis Paramètres › Votre forfait.")}
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      <div className="space-y-6">
        {/* Header with usage */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Users className="h-5 w-5" />
                  {t("Gestion d'équipe")}
                </CardTitle>
                <CardDescription>
                  {t("Gérez les membres de votre entreprise")}
                </CardDescription>
              </div>
              <div className="text-right">
                <div className="text-2xl font-bold">{currentUserCount} / {maxUsers === 999 ? '∞' : maxUsers}</div>
                <div className="text-sm text-muted-foreground">{t("utilisateurs")}</div>
              </div>
            </div>
          </CardHeader>
        </Card>

        {/* Add member form — Direction ET RH peuvent inviter */}
        {canInviteMembers && (
          <Card>
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <UserPlus className="h-5 w-5" />
                {t("Ajouter un collaborateur")}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <Label htmlFor="member-name">{t("Prénom et Nom *")}</Label>
                  <Input
                    id="member-name"
                    type="text"
                    placeholder={t("Jean Dupont")}
                    value={memberDisplayName}
                    onChange={(e) => setMemberDisplayName(e.target.value)}
                    disabled={!canAddMore || isAdding}
                  />
                </div>
                <div>
                  <Label htmlFor="member-email">{t("Adresse email *")}</Label>
                  <Input
                    id="member-email"
                    type="email"
                    placeholder={t("collaborateur@entreprise.com")}
                    value={memberEmail}
                    onChange={(e) => setMemberEmail(e.target.value)}
                    disabled={!canAddMore || isAdding}
                  />
                </div>
                <div>
                  <Label>{t("Rôle")}</Label>
                  <Select
                    value={memberRole}
                    onValueChange={(v) => setMemberRole(v as TeamRole)}
                    disabled={!canAddMore || isAdding}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="exploitation">{t("Exploitation")}</SelectItem>
                      <SelectItem value="comptabilite">{t("Comptabilité")}</SelectItem>
                      <SelectItem value="rh">{t("RH")}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex items-end">
                  <Button
                    onClick={handleAddMember}
                    disabled={!canAddMore || isAdding || !memberEmail.trim() || !memberDisplayName.trim()}
                    className="w-full"
                  >
                    {isAdding ? (
                      <Loader2 className="h-4 w-4 animate-spin mr-2" />
                    ) : (
                      <UserPlus className="h-4 w-4 mr-2" />
                    )}
                    {t("Ajouter")}
                  </Button>
                </div>
              </div>
              {!canAddMore && (
                <p className="text-sm text-amber-600 mt-2">
                  {t("Limite de")} {maxUsers} {t("utilisateur(s) atteinte pour votre forfait.")}
                </p>
              )}
            </CardContent>
          </Card>
        )}

        {/* Team members */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">{t("Membres de l'équipe")}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {members.map((member) => (
                <div
                  key={member.id}
                  className="flex items-center justify-between p-4 rounded-lg bg-muted/50"
                >
                  <div className="flex items-center gap-4">
                    <Avatar>
                      <AvatarFallback>
                        {(member.display_name?.[0] || member.email?.[0] || '?').toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-medium">
                          {member.display_name || member.email}
                        </span>
                        {member.isCurrentUser && (
                          <Badge variant="outline" className="text-xs">{t("Vous")}</Badge>
                        )}
                        {!member.user_id && (
                          <Badge variant="secondary" className="text-xs">{t("En attente de connexion")}</Badge>
                        )}
                      </div>
                      <div className="text-sm text-muted-foreground flex items-center gap-1">
                        <Mail className="h-3 w-3" />
                        {member.email}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <Badge variant={getRoleBadgeVariant(member.role)} className="flex items-center gap-1">
                      {getRoleIcon(member.role)}
                      {ROLE_LABELS[member.role]}
                    </Badge>
                    {canManageTeam && member.role !== 'direction' && !member.isCurrentUser && (
                      <div className="flex items-center gap-2">
                        <Select
                          value={member.role}
                          onValueChange={(v) => handleRoleChange(member.id, v as TeamRole)}
                        >
                          <SelectTrigger className="w-32">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="exploitation">{t("Exploitation")}</SelectItem>
                            <SelectItem value="comptabilite">{t("Comptabilité")}</SelectItem>
                            <SelectItem value="rh">{t("RH")}</SelectItem>
                          </SelectContent>
                        </Select>
                        {isOwner && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="text-destructive hover:text-destructive"
                            onClick={() => setMemberToRemove(member.id)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ))}

              {members.length === 0 && (
                <div className="text-center py-8 text-muted-foreground">
                  {t("Aucun membre dans l'équipe")}
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Role descriptions */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">{t("Rôles et permissions")}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {Object.entries(ROLE_LABELS).map(([role, label]) => (
                <div key={role} className="flex items-start gap-3">
                  {getRoleIcon(role as TeamRole)}
                  <div>
                    <div className="font-medium">{label}</div>
                    <div className="text-sm text-muted-foreground">
                      {ROLE_DESCRIPTIONS[role as TeamRole]}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Confirm remove member dialog */}
      <AlertDialog open={!!memberToRemove} onOpenChange={() => setMemberToRemove(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("Supprimer ce membre ?")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("Ce membre perdra l'accès aux données de l'entreprise. Cette action est irréversible.")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("Annuler")}</AlertDialogCancel>
            <AlertDialogAction onClick={handleRemoveMember} className="bg-destructive hover:bg-destructive/90">
              {t("Supprimer")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
