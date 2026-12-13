import { useState } from 'react';
import { asError } from '@/lib/errors';
import { 
  RefreshCw, 
  Shield, 
  Check, 
  X, 
  AlertTriangle, 
  Users, 
  ChevronDown,
  ChevronUp,
  Calculator,
  Map,
  Route,
  BarChart3,
  TrendingUp,
  FileText,
  FileSpreadsheet,
  Brain,
  Building2,
  UserCog,
  Truck,
  Users2,
  Bell,
  PieChart,
  Clock,
  Wallet,
  Star,
  Sparkles,
  Lock,
  Send,
  Loader2
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useLicense, FeatureKey } from '@/hooks/useLicense';
import { useTeam } from '@/hooks/useTeam';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { cn } from '@/lib/utils';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { t, dateLocale } from '@/lib/i18n';

// Feature categories with their features
const FEATURE_CATEGORIES = [
  {
    name: 'Calculs & Itinéraires',
    icon: Calculator,
    features: [
      { key: 'basic_calculator', label: t("Calculateur de coûts"), description: t("Calcul des coûts de transport"), plans: ['optiflow'] },
      { key: 'itinerary_planning', label: t("Planification itinéraire"), description: t("Création d'itinéraires avec arrêts"), plans: ['optiflow'] },
      { key: 'saved_tours', label: t("Tournées sauvegardées"), description: t("Enregistrement des tournées"), plans: ['optiflow'] },
      { key: 'auto_pricing_basic', label: t("Tarification automatique"), description: t("Calcul automatique des prix"), plans: ['optiflow'] },
      { key: 'auto_pricing', label: t("Tarification avancée"), description: t("Marges dynamiques et prix clients"), plans: ['optiflow'] },
    ],
  },
  {
    name: 'Dashboard & Analytics',
    icon: BarChart3,
    features: [
      { key: 'dashboard_basic', label: t("Dashboard basique"), description: t("Vue d'ensemble des activités"), plans: ['optiflow'] },
      { key: 'dashboard_analytics', label: t("Analytics avancés"), description: t("Graphiques et statistiques détaillés"), plans: ['optiflow'] },
      { key: 'dynamic_charts', label: t("Graphiques dynamiques"), description: t("Visualisations interactives"), plans: ['optiflow'] },
      { key: 'forecast', label: t("Prévisionnel"), description: t("Projections et tendances"), plans: ['optiflow'] },
      { key: 'trip_history', label: t("Historique trajets"), description: t("Suivi des trajets passés"), plans: ['optiflow'] },
      { key: 'monthly_tracking', label: t("Suivi mensuel"), description: t("Rapports mensuels"), plans: ['optiflow'] },
    ],
  },
  {
    name: 'Analyse des coûts',
    icon: TrendingUp,
    features: [
      { key: 'cost_analysis_basic', label: t("Analyse coûts basique"), description: t("Répartition des coûts"), plans: ['optiflow'] },
      { key: 'cost_analysis', label: t("Analyse coûts avancée"), description: t("Analyse détaillée et comparaisons"), plans: ['optiflow'] },
      { key: 'margin_alerts', label: t("Alertes marges"), description: t("Notifications sur marges faibles"), plans: ['optiflow'] },
    ],
  },
  {
    name: 'Clients & Devis',
    icon: Users2,
    features: [
      { key: 'client_analysis_basic', label: t("Gestion clients"), description: t("Liste et fiches clients"), plans: ['optiflow'] },
      { key: 'client_analysis', label: t("Analyse clients avancée"), description: t("Rentabilité par client"), plans: ['optiflow'] },
      { key: 'smart_quotes', label: t("Devis intelligents"), description: t("Génération automatique de devis"), plans: ['optiflow'] },
    ],
  },
  {
    name: 'Flotte & Conducteurs',
    icon: Truck,
    features: [
      { key: 'fleet_basic', label: t("Gestion flotte basique"), description: t("Liste des véhicules"), plans: ['optiflow'] },
      { key: 'fleet_management', label: t("Gestion flotte avancée"), description: t("Suivi kilométrique et coûts"), plans: ['optiflow'] },
      { key: 'multi_drivers', label: t("Multi-conducteurs"), description: t("Gestion de plusieurs conducteurs"), plans: ['optiflow'] },
      { key: 'unlimited_vehicles', label: t("Véhicules illimités"), description: t("Pas de limite de véhicules"), plans: ['optiflow'] },
    ],
  },
  {
    name: 'Exports',
    icon: FileText,
    features: [
      { key: 'pdf_export_basic', label: t("Export PDF basique"), description: t("Export simple en PDF"), plans: ['optiflow'] },
      { key: 'pdf_export_pro', label: t("Export PDF Pro"), description: t("PDF personnalisés avec logo"), plans: ['optiflow'] },
      { key: 'excel_export', label: t("Export Excel"), description: t("Export des données en Excel"), plans: ['optiflow'] },
    ],
  },
  {
    name: 'Intelligence Artificielle',
    icon: Brain,
    features: [
      { key: 'ai_optimization', label: t("Optimisation IA"), description: t("Optimisation des trajets par IA"), plans: ['optiflow'] },
      { key: 'ai_pdf_analysis', label: t("Analyse PDF IA"), description: t("Extraction de données depuis PDF"), plans: ['optiflow'] },
    ],
  },
  {
    name: 'Équipe & Entreprise',
    icon: Building2,
    features: [
      { key: 'multi_users', label: t("Multi-utilisateurs"), description: t("Plusieurs comptes utilisateurs"), plans: ['optiflow'] },
      { key: 'multi_agency', label: t("Multi-agences"), description: t("Gestion de plusieurs agences"), plans: ['optiflow'] },
      { key: 'company_invite_members', label: t("Inviter des membres"), description: t("Ajouter des collaborateurs"), plans: ['optiflow'] },
      { key: 'company_data_sharing', label: t("Partage de données"), description: t("Données partagées entre membres"), plans: ['optiflow'] },
      { key: 'realtime_notifications', label: t("Notifications temps réel"), description: t("Alertes instantanées"), plans: ['optiflow'] },
      { key: 'tms_erp_integration', label: t("Intégration TMS/ERP"), description: t("Connexion aux systèmes externes"), plans: ['optiflow'] },
    ],
  },
] as const;

type PlanType = 'optiflow';

export function LicenseSyncSettings() {
  const { toast } = useToast();
  const { isDirection } = useTeam();
  const { licenseData, planType, refreshLicense, isOffline, hasFeature } = useLicense();
  const [syncing, setSyncing] = useState(false);
  const [lastSync, setLastSync] = useState<Date | null>(null);
  const [expandedCategories, setExpandedCategories] = useState<string[]>(['Calculs & Itinéraires']);
  
  // Access request state
  const [requestDialogOpen, setRequestDialogOpen] = useState(false);
  const [selectedFeatureForRequest, setSelectedFeatureForRequest] = useState<{ key: string; label: string } | null>(null);
  const [requestMessage, setRequestMessage] = useState('');
  const [sendingRequest, setSendingRequest] = useState(false);

  const handleSyncLicense = async () => {
    if (isOffline) {
      toast({
        title: t("Mode hors-ligne"),
        description: t("Synchronisation impossible sans connexion internet"),
        variant: "destructive",
      });
      return;
    }

    setSyncing(true);
    try {
      await refreshLicense();
      
      const channel = new BroadcastChannel('optiflow-license-sync');
      channel.postMessage({ action: 'refresh' });
      channel.close();
      
      setLastSync(new Date());
      
      toast({
        title: t("Licence synchronisée"),
        description: t("Vos fonctionnalités ont été mises à jour"),
      });
    } catch (error) {
      console.error('Sync error:', error);
      toast({
        title: t("Erreur de synchronisation"),
        description: t("Impossible de synchroniser la licence"),
        variant: "destructive",
      });
    } finally {
      setSyncing(false);
    }
  };

  const handleSyncAllCompanyUsers = async () => {
    if (isOffline) {
      toast({
        title: t("Mode hors-ligne"),
        description: t("Synchronisation impossible sans connexion internet"),
        variant: "destructive",
      });
      return;
    }

    setSyncing(true);
    try {
      const { data, error } = await supabase.functions.invoke('validate-license', {
        body: { 
          action: 'sync-company',
          companyIdentifier: licenseData?.code,
          email: licenseData?.email,
        },
      });

      if (error) throw error;

      await refreshLicense();
      setLastSync(new Date());
      
      toast({
        title: t("Synchronisation entreprise"),
        description: t("{0} utilisateurs notifiés de la mise à jour", data?.syncedCount || 0),
      });
    } catch (error) {
      console.error('Company sync error:', error);
      toast({
        title: t("Erreur de synchronisation"),
        description: t("Impossible de synchroniser l'entreprise"),
        variant: "destructive",
      });
    } finally {
      setSyncing(false);
    }
  };

  const toggleCategory = (categoryName: string) => {
    setExpandedCategories(prev => 
      prev.includes(categoryName) 
        ? prev.filter(c => c !== categoryName)
        : [...prev, categoryName]
    );
  };

  const handleOpenRequestDialog = (featureKey: string, featureLabel: string) => {
    setSelectedFeatureForRequest({ key: featureKey, label: featureLabel });
    setRequestMessage('');
    setRequestDialogOpen(true);
  };

  const handleSendAccessRequest = async () => {
    if (!selectedFeatureForRequest) return;
    
    setSendingRequest(true);
    try {
      const { data, error } = await supabase.rpc('create_access_request', {
        p_requested_features: [selectedFeatureForRequest.key],
        p_message: requestMessage || null,
      });

      if (error) throw error;

      toast({
        title: t("Demande envoyée"),
        description: t("Votre administrateur a été notifié de votre demande."),
      });
      
      setRequestDialogOpen(false);
      setSelectedFeatureForRequest(null);
      setRequestMessage('');
    } catch (caught) {
      const err = asError(caught);
      console.error('Error sending request:', err);
      toast({
        title: t("Erreur"),
        description: err.message || t("Impossible d'envoyer la demande"),
        variant: "destructive",
      });
    } finally {
      setSendingRequest(false);
    }
  };

  const getPlanBadge = () => <Badge className="bg-primary text-primary-foreground">{t("OptiFlow")}</Badge>;

  const isFeatureAvailable = (featurePlans: readonly string[]) => {
    return featurePlans.includes(planType);
  };

  const getFeatureStatus = (featureKey: string, featurePlans: readonly string[]) => {
    const planHasFeature = featurePlans.includes(planType);
    const actuallyEnabled = hasFeature(featureKey as FeatureKey);
    
    if (actuallyEnabled) return 'enabled';
    if (planHasFeature && !actuallyEnabled) return 'disabled-by-admin';
    return 'not-in-plan';
  };

  // Count features
  const totalFeatures = FEATURE_CATEGORIES.reduce((sum, cat) => sum + cat.features.length, 0);
  const enabledFeatures = FEATURE_CATEGORIES.reduce((sum, cat) => 
    sum + cat.features.filter(f => hasFeature(f.key as FeatureKey)).length, 0
  );

  return (
    <div className="space-y-6">
      {/* License Info Card */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-primary/10">
                <Shield className="w-5 h-5 text-primary" />
              </div>
              <div>
                <CardTitle className="text-lg">{t("Licence & Fonctionnalités")}</CardTitle>
                <CardDescription>{t("Synchronisez votre licence pour mettre à jour vos fonctionnalités")}</CardDescription>
              </div>
            </div>
            {getPlanBadge()}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* License Info */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 p-4 bg-secondary/30 rounded-lg">
            <div>
              <p className="text-xs text-muted-foreground">{t("Email")}</p>
              <p className="font-medium truncate">{licenseData?.email || '-'}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">{t("Entreprise")}</p>
              <p className="font-medium truncate">{licenseData?.companyName || '-'}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">{t("Forfait")}</p>
              <p className="font-medium capitalize">{planType}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">{t("Fonctionnalités")}</p>
              <p className="font-medium">{enabledFeatures} / {totalFeatures}</p>
            </div>
          </div>

          {/* Offline Warning */}
          {isOffline && (
            <div className="flex items-center gap-2 p-3 bg-amber-500/10 border border-amber-500/30 rounded-lg text-amber-600">
              <AlertTriangle className="w-4 h-4" />
              <span className="text-sm">{t("Mode hors-ligne - Synchronisation impossible")}</span>
            </div>
          )}

          {/* Sync Buttons */}
          <div className="flex flex-col sm:flex-row gap-3">
            <Button
              onClick={handleSyncLicense}
              disabled={syncing || isOffline}
              variant="outline"
              className="flex-1 gap-2"
            >
              {syncing ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <RefreshCw className="w-4 h-4" />
              )}
              Synchroniser ma licence
            </Button>
            
            {/* Réservé à la Direction : agit sur tous les comptes de la société. */}
            {isDirection && (
              <Button
                onClick={handleSyncAllCompanyUsers}
                disabled={syncing || isOffline}
                variant="gradient"
                className="flex-1 gap-2"
              >
                {syncing ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <Users className="w-4 h-4" />
                )}
                Synchroniser toute l'entreprise
              </Button>
            )}
          </div>

          {lastSync && (
            <p className="text-xs text-muted-foreground text-center">
              {t("Dernière synchronisation :")} {lastSync.toLocaleTimeString(dateLocale())}
            </p>
          )}
        </CardContent>
      </Card>

      {/* Features List Card */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-primary/10">
              <Sparkles className="w-5 h-5 text-primary" />
            </div>
            <div>
              <CardTitle className="text-lg">{t("Liste des fonctionnalités")}</CardTitle>
              <CardDescription>
                {t("Toutes les fonctionnalités disponibles selon votre forfait")}
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {/* Legend */}
          <div className="flex flex-wrap gap-4 p-3 bg-secondary/30 rounded-lg text-xs">
            <div className="flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5 text-success" />
              <span>{t("Activé")}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-amber-500" />
              <span>{t("Désactivé par admin")}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <X className="w-3.5 h-3.5 text-muted-foreground" />
              <span>{t("Non inclus dans le forfait")}</span>
            </div>
          </div>

          {/* Categories */}
          <div className="space-y-2">
            {FEATURE_CATEGORIES.map((category) => {
              const CategoryIcon = category.icon;
              const isExpanded = expandedCategories.includes(category.name);
              const categoryEnabledCount = category.features.filter(f => 
                hasFeature(f.key as FeatureKey)
              ).length;
              
              return (
                <div key={category.name} className="border border-border/50 rounded-lg overflow-hidden">
                  <button
                    onClick={() => toggleCategory(category.name)}
                    className="w-full flex items-center justify-between p-3 hover:bg-secondary/50 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <CategoryIcon className="w-4 h-4 text-primary" />
                      <span className="font-medium">{t(category.name)}</span>
                      <Badge variant="secondary" className="text-xs">
                        {categoryEnabledCount}/{category.features.length}
                      </Badge>
                    </div>
                    {isExpanded ? (
                      <ChevronUp className="w-4 h-4 text-muted-foreground" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-muted-foreground" />
                    )}
                  </button>
                  
                  {isExpanded && (
                    <div className="border-t border-border/50 divide-y divide-border/30">
                      {category.features.map((feature) => {
                        const status = getFeatureStatus(feature.key, feature.plans);
                        
                        return (
                          <div
                            key={feature.key}
                            className={cn(
                              "flex items-center justify-between p-3 pl-10",
                              status === 'not-in-plan' && "opacity-50"
                            )}
                          >
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-medium text-sm">{feature.label}</span>
                                {false && (
                                  <Badge className="bg-gradient-to-r from-purple-500 to-pink-500 text-white text-[10px] px-1.5 py-0">
                                    {t("Entreprise")}
                                  </Badge>
                                )}
                                {false && (
                                  <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                                    {t("Pro+")}
                                  </Badge>
                                )}
                              </div>
                              <p className="text-xs text-muted-foreground truncate">
                                {feature.description}
                              </p>
                            </div>
                            
                            <div className="ml-3 flex items-center gap-2">
                              {status === 'enabled' && (
                                <div className="flex items-center gap-1 text-success">
                                  <Check className="w-4 h-4" />
                                </div>
                              )}
                              {status === 'disabled-by-admin' && (
                                <div className="flex items-center gap-2">
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-7 text-xs gap-1 border-amber-500/50 text-amber-600 hover:bg-amber-500/10 hover:text-amber-700"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleOpenRequestDialog(feature.key, feature.label);
                                    }}
                                  >
                                    <Send className="w-3 h-3" />
                                    {t("Demander")}
                                  </Button>
                                  <Lock className="w-4 h-4 text-amber-500" />
                                </div>
                              )}
                              {status === 'not-in-plan' && (
                                <div className="flex items-center gap-1 text-muted-foreground">
                                  <X className="w-4 h-4" />
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Access Request Dialog */}
      <Dialog open={requestDialogOpen} onOpenChange={setRequestDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Send className="w-5 h-5 text-primary" />
              {t("Demander l'accès")}
            </DialogTitle>
            <DialogDescription>
              {t("Envoyez une demande à votre administrateur pour activer cette fonctionnalité.")}
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4 py-4">
            {selectedFeatureForRequest && (
              <div className="p-3 rounded-lg bg-primary/5 border border-primary/20">
                <p className="text-sm font-medium text-primary">
                  {t("Fonctionnalité demandée")}
                </p>
                <p className="text-sm text-foreground mt-1">
                  {selectedFeatureForRequest.label}
                </p>
              </div>
            )}
            
            <div className="space-y-2">
              <Label htmlFor="request-message">{t("Message (optionnel)")}</Label>
              <Textarea
                id="request-message"
                placeholder={t("Expliquez pourquoi vous avez besoin de cette fonctionnalité...")}
                value={requestMessage}
                onChange={(e) => setRequestMessage(e.target.value)}
                rows={3}
              />
            </div>
          </div>
          
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setRequestDialogOpen(false)}
              disabled={sendingRequest}
            >
              {t("Annuler")}
            </Button>
            <Button
              onClick={handleSendAccessRequest}
              disabled={sendingRequest}
              className="gap-2"
            >
              {sendingRequest ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  {t("Envoi...")}
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  {t("Envoyer la demande")}
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
