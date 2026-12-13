import { useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { markTutorialSeen } from '@/components/opti-settings/tutorialSeen';
import { Button } from '@/components/ui/button';
import { ChevronRight, ChevronLeft, Sparkles, CheckCircle2, FileSpreadsheet, Settings } from 'lucide-react';
import { cn } from '@/lib/utils';
import { CATEGORY_ACCENT } from '@/config/categoryAccent';
import { useVisibleNavigation } from '@/hooks/useVisibleNavigation';
import type { NavCategoryId } from '@/config/appNavigation';
import { useLicense } from '@/hooks/useLicense';
import { planTutorialStep, visibleDetails, type TutorialDetail } from '@/lib/tutorialPlan';
import { CreditCard } from 'lucide-react';
import { t } from '@/lib/i18n';

/**
 * Tutoriel de premier lancement : un pas par espace de l'accueil, dans l'ordre de
 * NAV_CATEGORIES et seulement les espaces auxquels l'utilisateur a accès, chacun
 * avec ses fonctions principales ; puis l'import Excel et les paramètres.
 * Clé « déjà vu » : voir TUTORIAL_SEEN_KEY (MainLayout).
 */
// v2 (nov. 2026) : tutoriel complété — revu une fois par tous les utilisateurs.
export const TUTORIAL_SEEN_KEY = 'optiflow_tutorial_v2_seen';

const BRAND_ACCENT = { from: 'hsl(var(--primary))', to: 'hsl(var(--secondary))' };
const DONE_ACCENT = { from: 'hsl(152 65% 42%)', to: 'hsl(152 65% 30%)' };

const CATEGORY_TEXT: Record<NavCategoryId, string> = {
  exploitation: t("Le quotidien : vos tournées, vos lignes et vos clients."),
  geoloc: t("Des itinéraires adaptés aux poids lourds."),
  parc: t("Votre flotte et ceux qui la conduisent."),
  palettes: t("Le compte palettes de chaque client et les bons à faire signer."),
  rh: t("Vos conducteurs, votre équipe et leurs accès."),
  'appels-offres': t("Gagnez de nouveaux contrats au bon prix."),
  comptabilite: t("Facturer vos donneurs d'ordre et suivre vos charges."),
  rentabilite: t("Votre marge, en un coup d'œil."),
};

const CATEGORY_DETAILS: Record<NavCategoryId, TutorialDetail[]> = {
  exploitation: [
    ['Planning : vos tournées par jour, conducteur et véhicule', '/planning'],
    ['Tournées, avec en onglets l\'itinéraire poids lourd et l\'analyse par IA', '/tours', '/itinerary', '/ai-analysis'],
    ['Calculateur de coût et historique des trajets', '/calculator', '/history'],
    ['Création de ligne et optimisation des tournées', '/line-montage'],
    ['Clients avec leur grille tarifaire, et devis par client en onglet', '/clients', '/tenders'],
  ],
  geoloc: [
    ["Calcul d'itinéraire poids lourd : ponts bas, restrictions, zones interdites", '/itinerary'],
    ['Analyse de vos trajets par IA', '/ai-analysis'],
    ['Tournées enregistrées', '/tours'],
  ],
  parc: [
    ['Véhicules : suivi et coûts, avec en onglets les conducteurs et les rapports par véhicule', '/vehicles', '/drivers', '/vehicle-reports'],
    ["Conducteurs : chacun installe l'appli OptiFlow Conducteur par son lien personnel, sans mot de passe", '/drivers'],
    ['Immobilisations : véhicules en panne, en entretien ou au garage, signalés dans le planning', '/downtimes'],
    ['Carburant', '/fuel'],
  ],
  palettes: [
    ['Compte palettes : stock, solde par client, échanges', '/pallets'],
    ['Bons de palettes à imprimer, signés à la main par le conducteur et le client', '/pallets'],
  ],
  rh: [
    ['Conducteurs : fiche, coûts, absences, import depuis Excel', '/drivers'],
    ['Remontées conducteurs : heures pointées, nuit, repas, découchers, pleins, frais, check-lists, pannes et documents', '/driver-activity'],
    ['Équipe : invitez vos collaborateurs et choisissez leurs onglets', '/team'],
    ['« Mes accès » : les onglets ouverts pour votre compte', '/my-restrictions'],
  ],
  'appels-offres': [
    ['Devis par client, avec la grille tarifaire appliquée automatiquement', '/tenders'],
    ['Lien envoyé au client pour accepter le devis en ligne', '/tenders'],
    ['Comparaison avec vos tournées passées', '/tours', '/calculator'],
  ],
  comptabilite: [
    ["Facture mensuelle par donneur d'ordre, à partir des tournées réalisées", '/invoices'],
    ['Factures électroniques Factur-X, avoirs, export comptable (FEC), indexation gazole', '/invoices'],
    ['Expert-comptable : dossier du mois (factures Factur-X, FEC, fiches de paie) et lien d\'accès en lecture seule pour votre cabinet', '/accountant'],
    ['Pénalités : retenues des clients, retards de paiement (décompte PDF), amendes et PV', '/penalties'],
    ["Charges fixes, avec import Excel ; votre abonnement OptiGroup y est compté d'office", '/charges'],
    ['Prévisionnel de vos revenus et dépenses', '/forecast'],
  ],
  rentabilite: [
    ['Analyse de la marge par tournée, client et période', '/dashboard'],
    ['Prévisionnel', '/forecast'],
    ['Prédictions et analyses par IA', '/ai-analysis'],
    ['Historique des trajets', '/history'],
    ['Calculée avec toutes vos charges, abonnement compris', '/charges', '/dashboard'],
  ],
};

interface Step {
  icon: typeof Sparkles;
  title: string;
  description: string;
  details?: string[];
  accent: { from: string; to: string };
}

interface TutorialDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function TutorialDialog({ open, onOpenChange }: TutorialDialogProps) {
  const categories = useVisibleNavigation();
  const { licenseData } = useLicense();
  const openPaths = new Set(categories.flatMap((c) => c.pages.map((p) => p.to)));
  const planStep = planTutorialStep(licenseData?.planName, 'OptiFlow', t("Paramètres › Votre forfait"));
  const [step, setStep] = useState(0);

  const steps: Step[] = [
    {
      icon: Sparkles,
      title: t("Bienvenue sur OptiFlow"),
      description: t("Votre logiciel de gestion et de rentabilité pour la traction et la distribution. Voici en quelques étapes tout ce que vous pouvez y faire."),
      details: [
        t("Depuis l'accueil, chaque icône ouvre un espace"),
        t("Dans un espace, la barre à gauche donne accès à ses pages"),
        t("La maison en haut vous ramène à l'accueil"),
      ],
      accent: BRAND_ACCENT,
    },
    ...categories.map((c) => ({
      icon: c.icon,
      title: c.label,
      description: CATEGORY_TEXT[c.id],
      details: visibleDetails(CATEGORY_DETAILS[c.id], openPaths),
      accent: CATEGORY_ACCENT[c.id],
    })),
    { icon: CreditCard, ...planStep, accent: BRAND_ACCENT },
    {
      icon: FileSpreadsheet,
      title: t("Importez vos données"),
      description: t("Pas besoin de tout ressaisir : reprenez vos fichiers Excel existants."),
      details: [
        t("Bouton « Importer Excel » sur les pages Conducteurs, Charges fixes, Tournées…"),
        t("N'importe quel tableau : les colonnes sont reconnues toutes seules"),
        t("Ou partez du modèle Excel à télécharger, puis importez-le"),
      ],
      accent: BRAND_ACCENT,
    },
    {
      icon: Settings,
      title: t("Paramètres et connexion"),
      description: t("Les paramètres de votre société sont accessibles depuis la barre à gauche."),
      details: [
        t("Fiche société, logo et coordonnées affichés sur vos documents"),
        t("Pour revenir : opti-group.fr › Se connecter, avec votre adresse e-mail"),
      ],
      accent: BRAND_ACCENT,
    },
    {
      icon: CheckCircle2,
      title: t("Vous êtes prêt !"),
      description: t("Vous connaissez maintenant {0}. Vous pouvez relancer ce tutoriel depuis les paramètres à tout moment.", categories.length > 1 ? `vos ${categories.length} espaces` : 'votre espace'),
      details: [t("Une question ? Le bouton Support, sur l'accueil ou en bas de la barre à gauche")],
      accent: DONE_ACCENT,
    },
  ];

  const safeStep = Math.min(step, steps.length - 1);
  const current = steps[safeStep];
  const isLast = safeStep === steps.length - 1;
  const isFirst = safeStep === 0;
  const Icon = current.icon;

  const close = () => {
    // Marqué « vu » à la fermeture : un rechargement pendant le tutoriel le rouvre.
    markTutorialSeen(TUTORIAL_SEEN_KEY);
    onOpenChange(false);
    setStep(0);
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) close(); }}>
      <DialogContent className="sm:max-w-lg p-0 overflow-hidden gap-0 border-0">
        <div className="h-1 bg-muted">
          <div
            className="h-full bg-primary transition-all duration-500 ease-out"
            style={{ width: `${((safeStep + 1) / steps.length) * 100}%` }}
          />
        </div>

        <div className="px-8 pt-8 pb-6 flex flex-col items-center text-center">
          <div
            className="w-20 h-20 rounded-2xl flex items-center justify-center mb-6 text-white shadow-md"
            style={{ background: `linear-gradient(135deg, ${current.accent.from}, ${current.accent.to})` }}
          >
            <Icon className="w-10 h-10" strokeWidth={2} />
          </div>
          <p className="text-xs text-muted-foreground mb-2">{safeStep + 1} / {steps.length}</p>
          <DialogTitle className="text-xl font-bold text-foreground mb-3">{current.title}</DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground leading-relaxed max-w-sm">{current.description}</DialogDescription>
          {current.details && current.details.length > 0 && (
            <ul className="mt-5 w-full space-y-2.5 text-left">
              {current.details.map((d) => (
                <li key={d} className="flex items-start gap-2.5 text-sm text-foreground/80">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: current.accent.from }} />
                  {t(d)}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex justify-center gap-1.5 pb-4">
          {steps.map((s, i) => (
            <button
              key={s.title}
              onClick={() => setStep(i)}
              aria-label={t("Étape {0}", i + 1)}
              className={cn(
                'w-2 h-2 rounded-full transition-all duration-300',
                i === safeStep ? 'bg-primary w-6' : 'bg-muted-foreground/30 hover:bg-muted-foreground/50'
              )}
            />
          ))}
        </div>

        <div className="px-8 pb-6 flex items-center justify-between">
          {isFirst ? (
            <Button variant="ghost" size="sm" onClick={close} className="text-muted-foreground">{t("Passer")}</Button>
          ) : (
            <Button variant="ghost" size="sm" onClick={() => setStep(safeStep - 1)}>
              <ChevronLeft className="w-4 h-4 mr-1" />
              {t("Précédent")}
            </Button>
          )}
          <Button onClick={() => (isLast ? close() : setStep(safeStep + 1))} size="sm">
            {isLast ? 'Commencer' : (<>Suivant<ChevronRight className="w-4 h-4 ml-1" /></>)}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
