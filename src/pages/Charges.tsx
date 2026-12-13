import { useState, useEffect } from 'react';
import { Plus, Trash2, Edit2, Building2, Shield, Car, FileText, Wrench, MoreHorizontal, Check, X, Calendar, CalendarDays, CalendarRange, Copy, Lock, Upload, Package, EyeOff, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { useApp } from '@/context/AppContext';
import { useCloudCharges } from '@/hooks/useCloudCharges';
import { usePlanLimits } from '@/hooks/usePlanLimits';
import { useNavigate } from 'react-router-dom';
import type { FixedCharge } from '@/types';
import { cn } from '@/lib/utils';
import { DataImportDialog } from '@/components/import/DataImportDialog';
import type { ImportRow } from '@/lib/importCore';
import { CHARGE_FIELDS, CHARGE_TEMPLATE_EXAMPLES, CHARGE_TEMPLATE_HELP, chargeKey, toCharges, type ChargeKind } from '@/lib/chargeImport';
import { toast } from 'sonner';
import { FeatureGate } from '@/components/license/FeatureGate';
import { ChargePresetsDialog } from '@/components/charges/ChargePresetsDialog';
import { useTeam } from '@/hooks/useTeam';
import { t } from '@/lib/i18n';

const categoryIcons = {
  insurance: Shield,
  leasing: Car,
  administrative: FileText,
  maintenance: Wrench,
  other: MoreHorizontal,
};

const categoryLabels = {
  insurance: 'Assurance',
  leasing: t("Crédit-bail"),
  administrative: 'Administratif',
  maintenance: 'Entretien',
  other: 'Autre',
};

const periodicityLabels = {
  daily: 'Journalier',
  monthly: 'Mensuel',
  yearly: 'Annuel',
};

export default function Charges() {
  // Local context only for settings
  const { settings } = useApp();
  
  // Cloud charges hook for shared data sync
  const {
    charges,
    loading: chargesLoading,
    fetchCharges,
    createCharge: createCloudCharge,
    updateCharge: updateCloudCharge,
    deleteCharge: deleteCloudCharge,
  } = useCloudCharges();
  
  const { limits, checkLimit, isUnlimited } = usePlanLimits();
  // Seule la source serveur (company_users, via useTeam) fait foi pour le rôle :
  // un repli sur licenseData.userRole (mis en cache dans localStorage) serait
  // modifiable à la main par n'importe quel utilisateur et donnerait accès aux
  // charges fixes à n'importe qui.
  const { isDirection, currentUserRole, isLoading: isTeamLoading } = useTeam();
  const isComptabilite = currentUserRole === 'comptabilite';
  const navigate = useNavigate();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [addingPeriodicity, setAddingPeriodicity] = useState<'daily' | 'monthly' | 'yearly' | null>(null);
  const [formData, setFormData] = useState<Partial<FixedCharge>>({});
  const [importDialogOpen, setImportDialogOpen] = useState(false);
  const [presetsDialogOpen, setPresetsDialogOpen] = useState(false);
  
  // Fetch charges on mount if not already loaded
  useEffect(() => {
    if (charges.length === 0 && !chargesLoading) {
      fetchCharges();
    }
  }, []);
  
  // Direction et Comptabilité peuvent voir et modifier les charges.
  // Pendant le chargement du rôle, l'accès n'est jamais accordé par défaut
  // (un écran de chargement explicite s'affiche à la place, voir plus bas) —
  // accorder l'accès par défaut exposerait brièvement les charges fixes à
  // n'importe quel rôle le temps que la vraie valeur arrive du serveur.
  const canViewCharges = isDirection || isComptabilite;
  const canModifyCharges = isDirection || isComptabilite;
  
  const formatCurrency = (value: number) => 
    new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(value);

  // Convert to HT for calculation
  const toHT = (amount: number, isHT: boolean) => {
    if (isHT) return amount;
    return amount / (1 + settings.tvaRate / 100);
  };

  const getDailyAmountHT = (charge: FixedCharge) => {
    const amountHT = toHT(charge.amount, charge.isHT);
    switch (charge.periodicity) {
      case 'yearly':
        return amountHT / settings.workingDaysPerYear;
      case 'monthly':
        return amountHT / settings.workingDaysPerMonth;
      case 'daily':
        return amountHT;
    }
  };

  const totalDailyCostHT = charges.reduce((sum, charge) => sum + getDailyAmountHT(charge), 0);

  // Filter charges by periodicity
  const dailyCharges = charges.filter(c => c.periodicity === 'daily');
  const monthlyCharges = charges.filter(c => c.periodicity === 'monthly');
  const yearlyCharges = charges.filter(c => c.periodicity === 'yearly');
  // L'abonnement OptiGroup (ajouté d'office) ne compte pas dans les limites du forfait.
  const userCount = (list: FixedCharge[]) => list.filter(c => !c.system).length;

  // Check limits per periodicity
  const canAddDaily = checkLimit('maxDailyCharges', userCount(dailyCharges));
  const canAddMonthly = checkLimit('maxMonthlyCharges', userCount(monthlyCharges));
  const canAddYearly = checkLimit('maxYearlyCharges', userCount(yearlyCharges));

  const handleAdd = (periodicity: 'daily' | 'monthly' | 'yearly') => {
    // Check limits before allowing add
    const canAdd = periodicity === 'daily' ? canAddDaily : periodicity === 'monthly' ? canAddMonthly : canAddYearly;
    if (!canAdd) {
      toast.info(t("Limite atteinte pour votre forfait"), {
        description: t("Passez à un forfait supérieur pour ajouter plus de charges."),
      });
      return;
    }
    
    setIsAdding(true);
    setAddingPeriodicity(periodicity);
    setFormData({
      name: '',
      amount: 0,
      isHT: false,
      periodicity,
      category: 'other',
    });
  };

  const handleEdit = (charge: FixedCharge) => {
    setEditingId(charge.id);
    setFormData(charge);
  };

  const handleSave = async () => {
    if (isAdding) {
      const newCharge: FixedCharge = {
        id: Date.now().toString(),
        name: formData.name || t("Nouvelle charge"),
        amount: formData.amount || 0,
        isHT: formData.isHT ?? false,
        periodicity: formData.periodicity as 'daily' | 'monthly' | 'yearly' || 'monthly',
        category: formData.category as FixedCharge['category'] || 'other',
      };
      await createCloudCharge(newCharge);
      setIsAdding(false);
      setAddingPeriodicity(null);
    } else if (editingId) {
      const updatedCharge = { ...charges.find(c => c.id === editingId), ...formData, id: editingId } as FixedCharge;
      await updateCloudCharge(updatedCharge);
      setEditingId(null);
    }
    setFormData({});
  };

  const handleCancel = () => {
    setIsAdding(false);
    setAddingPeriodicity(null);
    setEditingId(null);
    setFormData({});
  };

  const handleDelete = async (id: string) => {
    // Même garde-fou que pour les autres suppressions de l'app (véhicules, clients,
    // devis, conducteurs...) : sans confirmation, un clic supprimait la charge fixe
    // définitivement et instantanément.
    if (!window.confirm(t("Supprimer cette charge fixe ?"))) return;
    await deleteCloudCharge(id);
  };

  const handleDuplicate = (charge: FixedCharge) => {
    const duplicatedCharge: FixedCharge = {
      ...charge,
      id: Date.now().toString(),
      name: t("{0} (copie)", charge.name),
    };
    void createCloudCharge(duplicatedCharge);
  };

  // Import Excel : charges reconnues dans n'importe quel tableau, sans doublon de nom.
  const handleImportCharges = async (rows: ImportRow[], columns: Record<string, string | undefined>) => {
    const CAT: Record<ChargeKind, FixedCharge['category']> = {
      insurance: 'insurance', leasing: 'leasing', office: 'administrative', maintenance: 'maintenance',
      personnel: 'other', vehicle: 'other', other: 'other',
    };
    const known = new Set(charges.map((c) => chargeKey(c.name)));
    const list = toCharges(rows, columns);
    let created = 0;
    const errors: string[] = [];
    for (let index = 0; index < list.length; index++) {
      const c = list[index];
      const k = chargeKey(c.name);
      if (known.has(k)) continue;
      known.add(k);
      const ok = await createCloudCharge({
        id: `imported_${Date.now()}_${index}`,
        name: c.name,
        amount: c.amount,
        isHT: c.taxMode === 'ht',
        periodicity: c.period,
        category: CAT[c.kind],
      }, { silent: true });
      if (ok) created++;
      else errors.push(t("{0} : non enregistrée", c.name));
    }
    return { created, skipped: list.length - created - errors.length, errors };
  };

  const renderForm = () => (
    <div className="glass-card p-6 space-y-4 opacity-0 animate-scale-in" style={{ animationFillMode: 'forwards' }}>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="name">{t("Nom de la charge")}</Label>
          <Input
            id="name"
            value={formData.name || ''}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            placeholder={t("Ex: Assurance véhicule")}
          />
        </div>
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="amount">{t("Montant (€)")}</Label>
            <div className="flex items-center gap-2">
              <span className={cn("text-xs", formData.isHT ? "text-muted-foreground" : "font-medium text-foreground")}>{t("TTC")}</span>
              <Switch
                checked={formData.isHT ?? false}
                onCheckedChange={(checked) => setFormData({ ...formData, isHT: checked })}
              />
              <span className={cn("text-xs", formData.isHT ? "font-medium text-foreground" : "text-muted-foreground")}>{t("HT")}</span>
            </div>
          </div>
          <Input
            id="amount"
            type="number"
            step="0.01"
            value={formData.amount || ''}
            onChange={(e) => setFormData({ ...formData, amount: parseFloat(e.target.value) || 0 })}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="category">{t("Catégorie")}</Label>
          <Select
            value={formData.category}
            onValueChange={(value) => setFormData({ ...formData, category: value as FixedCharge['category'] })}
          >
            <SelectTrigger>
              <SelectValue placeholder={t("Sélectionner")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="insurance">{t("Assurance")}</SelectItem>
              <SelectItem value="leasing">{t("Crédit-bail")}</SelectItem>
              <SelectItem value="administrative">{t("Administratif")}</SelectItem>
              <SelectItem value="maintenance">{t("Entretien")}</SelectItem>
              <SelectItem value="other">{t("Autre")}</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="flex justify-end gap-3 pt-4">
        <Button variant="outline" onClick={handleCancel}>
          <X className="w-4 h-4 mr-2" />
          {t("Annuler")}
        </Button>
        <Button variant="gradient" onClick={handleSave}>
          <Check className="w-4 h-4 mr-2" />
          {t("Enregistrer")}
        </Button>
      </div>
    </div>
  );

  const renderChargeCard = (charge: FixedCharge, index: number) => {
    const Icon = categoryIcons[charge.category];
    const dailyAmountHT = getDailyAmountHT(charge);
    
    return (
      <div
        key={charge.id}
        className="glass-card p-5 opacity-0 animate-slide-up"
        style={{ animationDelay: `${(index + 1) * 50}ms`, animationFillMode: 'forwards' }}
      >
        {editingId === charge.id ? (
          renderForm()
        ) : (
          <>
            <div className="flex items-start justify-between mb-3">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-muted flex items-center justify-center">
                  <Icon className="w-4 h-4 text-muted-foreground" />
                </div>
                <div>
                  <h3 className="font-medium text-foreground text-sm">{charge.name}</h3>
                  <p className="text-xs text-muted-foreground">
                    {categoryLabels[charge.category]}
                  </p>
                </div>
              </div>
              {charge.system ? (
                <span className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-1 text-[11px] text-muted-foreground" title={t("Votre forfait OptiGroup, compté d'office et mis à jour automatiquement")}>
                  <Lock className="w-3 h-3" /> {t("Inclus d'office")}
                </span>
              ) : (
              <div className="flex gap-1">
                <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => handleDuplicate(charge)} title={t("Dupliquer")}>
                  <Copy className="w-3.5 h-3.5" />
                </Button>
                <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => handleEdit(charge)} title={t("Modifier")}>
                  <Edit2 className="w-3.5 h-3.5" />
                </Button>
                <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => handleDelete(charge.id)} title={t("Supprimer")}>
                  <Trash2 className="w-3.5 h-3.5 text-destructive" />
                </Button>
              </div>
              )}
            </div>
            <div className="space-y-2">
              <div className="flex justify-between items-center">
                <span className="text-xs text-muted-foreground">{t("Montant")}</span>
                <span className="font-medium text-foreground text-sm">
                  {formatCurrency(charge.amount)}
                  <span className="text-xs text-muted-foreground ml-1">
                    {charge.isHT ? 'HT' : 'TTC'}
                  </span>
                </span>
              </div>
              <div className="flex justify-between items-center pt-2 border-t border-border/50">
                <span className="text-xs text-muted-foreground">{t("Coût journalier HT")}</span>
                <span className="font-bold text-primary text-sm">
                  {formatCurrency(dailyAmountHT)}
                </span>
              </div>
            </div>
          </>
        )}
      </div>
    );
  };

  const renderPeriodicitySection = (
    title: string, 
    icon: React.ReactNode, 
    periodicity: 'daily' | 'monthly' | 'yearly',
    chargesList: FixedCharge[],
    color: string
  ) => {
    const total = chargesList.reduce((sum, c) => sum + c.amount, 0);
    const dailyTotalHT = chargesList.reduce((sum, c) => sum + getDailyAmountHT(c), 0);
    
    const limitKey = periodicity === 'daily' ? 'maxDailyCharges' : periodicity === 'monthly' ? 'maxMonthlyCharges' : 'maxYearlyCharges';
    const canAdd = checkLimit(limitKey, userCount(chargesList));
    const maxLimit = limits[limitKey];
    
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className={cn("w-10 h-10 rounded-lg flex items-center justify-center", color)}>
              {icon}
            </div>
            <div>
              <h2 className="text-lg font-semibold text-foreground">{title}</h2>
              <p className="text-sm text-muted-foreground">
                {chargesList.length}{!isUnlimited(limitKey) && `/${maxLimit}`} {t("charge(s) • Total:")} {formatCurrency(total)}
              </p>
            </div>
          </div>
          {canAdd ? (
            <Button size="sm" variant="outline" onClick={() => handleAdd(periodicity)}>
              <Plus className="w-4 h-4 mr-1" />
              {t("Ajouter")}
            </Button>
          ) : (
            <Button size="sm" variant="outline" onClick={() => toast.info(t("Limite atteinte pour votre forfait"), { description: t("Passez à un forfait supérieur pour ajouter plus de charges.") })} className="gap-1">
              <Lock className="w-3 h-3" />
              {t("Limite atteinte")}
            </Button>
          )}
        </div>
        
        {isAdding && addingPeriodicity === periodicity && renderForm()}
        
        {chargesList.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {chargesList.map((charge, index) => renderChargeCard(charge, index))}
          </div>
        ) : (
          <div className="glass-card p-8 text-center">
            <p className="text-muted-foreground text-sm">{t("Aucune charge")} {periodicityLabels[periodicity].toLowerCase()}</p>
          </div>
        )}
        
        {chargesList.length > 0 && (
          <div className="flex justify-end">
            <div className="text-sm text-muted-foreground">
              {t("Impact journalier HT:")} <span className="font-medium text-foreground">{formatCurrency(dailyTotalHT)}</span>
            </div>
          </div>
        )}
      </div>
    );
  };

  // Show access denied message for non-direction users
  if (isTeamLoading || (chargesLoading && charges.length === 0)) {
    return (
      <div className="space-y-8">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h1 className="text-3xl font-bold text-foreground">{t("Gestion des charges fixes")}</h1>
            <p className="text-muted-foreground mt-1">{t("Chargement...")}</p>
          </div>
        </div>
        <div className="glass-card p-12 flex items-center justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </div>
      </div>
    );
  }
  
  if (!canViewCharges) {
    return (
      <div className="space-y-8">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h1 className="text-3xl font-bold text-foreground">{t("Gestion des charges fixes")}</h1>
            <p className="text-muted-foreground mt-1">
              {t("Configurez vos charges récurrentes")}
            </p>
          </div>
        </div>
        
        <div className="glass-card p-12 text-center">
          <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center mx-auto mb-4">
            <EyeOff className="w-8 h-8 text-muted-foreground" />
          </div>
          <h3 className="text-xl font-semibold text-foreground mb-2">{t("Accès restreint")}</h3>
          <p className="text-muted-foreground max-w-md mx-auto">
            {t("Les charges fixes sont réservées aux utilisateurs avec le rôle")} <span className="font-medium text-foreground">{t("Direction")}</span>{t(". Contactez la direction de votre entreprise si vous avez besoin d'accéder à ces informations.")}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold text-foreground">{t("Gestion des charges fixes")}</h1>
          <p className="text-muted-foreground mt-1">
            {t("Configurez vos charges récurrentes")}
          </p>
        </div>
        {canModifyCharges && (
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setPresetsDialogOpen(true)} className="gap-2">
              <Package className="w-4 h-4" />
              {t("Presets")}
            </Button>
            <Button variant="outline" onClick={() => setImportDialogOpen(true)} className="gap-2">
              <Upload className="w-4 h-4" />
              {t("Importer Excel")}
            </Button>
          </div>
        )}
      </div>
      
      <ChargePresetsDialog
        open={presetsDialogOpen}
        onOpenChange={setPresetsDialogOpen}
      />

      <DataImportDialog
        open={importDialogOpen}
        onOpenChange={setImportDialogOpen}
        title={t("Importer des charges")}
        fields={CHARGE_FIELDS}
        templateName="modele-charges-optiflow"
        templateExamples={CHARGE_TEMPLATE_EXAMPLES}
        templateHelp={CHARGE_TEMPLATE_HELP}
        onImport={(rows, ctx) => handleImportCharges(rows, ctx.columns)}
      />
      {/* Summary Card */}
      <div className="glass-card p-6 opacity-0 animate-slide-up" style={{ animationDelay: '100ms', animationFillMode: 'forwards' }}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-destructive/20 flex items-center justify-center">
              <Building2 className="w-6 h-6 text-destructive" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">{t("Coût de structure journalier HT")}</p>
              <p className="text-2xl font-bold text-foreground">{formatCurrency(totalDailyCostHT)}</p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-sm text-muted-foreground">{t("Mensuel estimé HT")}</p>
            <p className="text-lg font-medium text-muted-foreground">
              {formatCurrency(totalDailyCostHT * settings.workingDaysPerMonth)}
            </p>
          </div>
        </div>
      </div>

      {/* Daily Charges */}
      <div className="opacity-0 animate-slide-up" style={{ animationDelay: '150ms', animationFillMode: 'forwards' }}>
        {renderPeriodicitySection(
          'Charges Journalières',
          <Calendar className="w-5 h-5 text-blue-400" />,
          'daily',
          dailyCharges,
          'bg-blue-500/20'
        )}
      </div>

      {/* Monthly Charges */}
      <div className="opacity-0 animate-slide-up" style={{ animationDelay: '200ms', animationFillMode: 'forwards' }}>
        {renderPeriodicitySection(
          'Charges Mensuelles',
          <CalendarDays className="w-5 h-5 text-purple-400" />,
          'monthly',
          monthlyCharges,
          'bg-purple-500/20'
        )}
      </div>

      {/* Yearly Charges */}
      <div className="opacity-0 animate-slide-up" style={{ animationDelay: '250ms', animationFillMode: 'forwards' }}>
        {renderPeriodicitySection(
          'Charges Annuelles',
          <CalendarRange className="w-5 h-5 text-amber-400" />,
          'yearly',
          yearlyCharges,
          'bg-amber-500/20'
        )}
      </div>

      {charges.length === 0 && !isAdding && canModifyCharges && (
        <div className="glass-card p-12 text-center">
          <Building2 className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
          <h3 className="text-lg font-medium text-foreground mb-2">{t("Aucune charge fixe")}</h3>
          <p className="text-muted-foreground mb-4">
            {t("Ajoutez vos frais de structure pour un calcul complet du coût de revient.")}
          </p>
        </div>
      )}
    </div>
  );
}
