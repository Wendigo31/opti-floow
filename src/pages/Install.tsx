import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Download, Smartphone, Check, Share, MoreVertical, Plus } from 'lucide-react';
import optiflowLogo from '@/assets/optiflow-logo.svg';
import { t } from '@/lib/i18n';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export default function Install() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isAndroid, setIsAndroid] = useState(false);

  useEffect(() => {
    // Detect platform
    const ua = navigator.userAgent;
    setIsIOS(/iPad|iPhone|iPod/.test(ua));
    setIsAndroid(/Android/.test(ua));

    // Check if already installed
    if (window.matchMedia('(display-mode: standalone)').matches) {
      setIsInstalled(true);
    }

    // Listen for install prompt
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);

    // Listen for app installed
    window.addEventListener('appinstalled', () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    });

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    };
  }, []);

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;

    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    
    if (outcome === 'accepted') {
      setIsInstalled(true);
    }
    setDeferredPrompt(null);
  };

  if (isInstalled) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <Card className="max-w-md w-full text-center">
          <CardHeader>
            <div className="mx-auto mb-4">
              <img src={optiflowLogo} alt={t("OptiFlow")} className="w-20 h-20" />
            </div>
            <CardTitle className="flex items-center justify-center gap-2 text-success">
              <Check className="w-6 h-6" />
              {t("Application installée")}
            </CardTitle>
            <CardDescription>
              {t("OptiFlow est maintenant disponible sur votre écran d'accueil")}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              {t("Vous pouvez fermer cette fenêtre et ouvrir l'application depuis votre écran d'accueil.")}
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <Card className="max-w-md w-full">
        <CardHeader className="text-center">
          <div className="mx-auto mb-4">
            <img src={optiflowLogo} alt={t("OptiFlow")} className="w-20 h-20" />
          </div>
          <CardTitle className="flex items-center justify-center gap-2">
            <Smartphone className="w-6 h-6 text-primary" />
            {t("Installer OptiFlow")}
          </CardTitle>
          <CardDescription>
            {t("Installez l'application sur votre appareil pour un accès rapide et hors-ligne")}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Avantages */}
          <div className="space-y-3">
            <div className="flex items-start gap-3">
              <Check className="w-5 h-5 text-success mt-0.5 flex-shrink-0" />
              <div>
                <p className="font-medium text-sm">{t("Accès rapide")}</p>
                <p className="text-xs text-muted-foreground">{t("Lancez l'app depuis votre écran d'accueil")}</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Check className="w-5 h-5 text-success mt-0.5 flex-shrink-0" />
              <div>
                <p className="font-medium text-sm">{t("Mode hors-ligne")}</p>
                <p className="text-xs text-muted-foreground">{t("Accédez à vos données sans connexion")}</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Check className="w-5 h-5 text-success mt-0.5 flex-shrink-0" />
              <div>
                <p className="font-medium text-sm">{t("Expérience native")}</p>
                <p className="text-xs text-muted-foreground">{t("Interface plein écran comme une app native")}</p>
              </div>
            </div>
          </div>

          {/* Installation button or instructions */}
          {deferredPrompt ? (
            <Button 
              onClick={handleInstallClick} 
              className="w-full gap-2"
              size="lg"
            >
              <Download className="w-5 h-5" />
              {t("Installer maintenant")}
            </Button>
          ) : isIOS ? (
            <div className="bg-muted/50 rounded-lg p-4 space-y-3">
              <p className="font-medium text-sm text-center">{t("Installation sur iOS")}</p>
              <div className="space-y-2 text-sm">
                <div className="flex items-center gap-2">
                  <span className="bg-primary text-primary-foreground rounded-full w-5 h-5 flex items-center justify-center text-xs">1</span>
                  <span className="flex items-center gap-1">
                    {t("Appuyez sur")} <Share className="w-4 h-4" /> {t("en bas de Safari")}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="bg-primary text-primary-foreground rounded-full w-5 h-5 flex items-center justify-center text-xs">2</span>
                  <span className="flex items-center gap-1">
                    {t("Faites défiler et appuyez sur")} <Plus className="w-4 h-4" /> {t("\"Sur l'écran d'accueil\"")}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="bg-primary text-primary-foreground rounded-full w-5 h-5 flex items-center justify-center text-xs">3</span>
                  <span>{t("Appuyez sur \"Ajouter\"")}</span>
                </div>
              </div>
            </div>
          ) : isAndroid ? (
            <div className="bg-muted/50 rounded-lg p-4 space-y-3">
              <p className="font-medium text-sm text-center">{t("Installation sur Android")}</p>
              <div className="space-y-2 text-sm">
                <div className="flex items-center gap-2">
                  <span className="bg-primary text-primary-foreground rounded-full w-5 h-5 flex items-center justify-center text-xs">1</span>
                  <span className="flex items-center gap-1">
                    {t("Appuyez sur")} <MoreVertical className="w-4 h-4" /> {t("en haut de Chrome")}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="bg-primary text-primary-foreground rounded-full w-5 h-5 flex items-center justify-center text-xs">2</span>
                  <span>{t("Sélectionnez \"Ajouter à l'écran d'accueil\"")}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="bg-primary text-primary-foreground rounded-full w-5 h-5 flex items-center justify-center text-xs">3</span>
                  <span>{t("Confirmez l'installation")}</span>
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-muted/50 rounded-lg p-4 text-center">
              <p className="text-sm text-muted-foreground">
                {t("Ouvrez cette page sur votre téléphone pour installer l'application")}
              </p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
