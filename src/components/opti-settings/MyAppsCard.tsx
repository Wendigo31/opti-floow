/**
 * « Mes autres logiciels » : ouvre OptiFret, OptiFlow ou OptiXpress sans retaper son mot de passe.
 * Fichier IDENTIQUE dans les 3 logiciels (src/components/opti-settings/MyAppsCard.tsx).
 * Ne s'affiche que si la personne a un compte dans un autre logiciel pour la même société.
 */
import { useEffect, useState } from 'react';
import { ExternalLink, LayoutGrid, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { supabase } from '@/integrations/supabase/client';
import { appIdFromName, handoffUrl, listOtherApps, type OtherApp } from '@/lib/handoff';
import { t } from '@/lib/i18n';

export function MyAppsCard({ appName }: { appName?: string }) {
  const app = appIdFromName(appName);
  const [apps, setApps] = useState<OtherApp[]>([]);
  const [opening, setOpening] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      if (!app) return;
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) return;
      try {
        const list = await listOtherApps(app, token);
        if (alive) setApps(list);
      } catch {
        /* service pas encore en ligne : la carte reste masquée */
      }
    })();
    return () => { alive = false; };
  }, [app]);

  if (!app || !apps.length) return null;

  const open = async (target: OtherApp) => {
    setOpening(target.app);
    // Onglet ouvert tout de suite (sinon le navigateur le bloque), adresse donnée ensuite.
    const tab = window.open('', '_blank');
    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) throw new Error('Session expirée : reconnectez-vous');
      const url = await handoffUrl(app, target.app, token);
      if (tab) tab.location.href = url;
      else window.location.href = url;
    } catch (e) {
      tab?.close();
      toast.error(`Ouverture impossible : ${(e as Error).message}`);
    } finally {
      setOpening(null);
    }
  };

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base"><LayoutGrid className="h-4 w-4 text-primary" /> {t("Mes autres logiciels")}</CardTitle>
        <CardDescription>{t("Votre société les utilise aussi : ouvrez-les sans retaper votre mot de passe.")}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap gap-2">
        {apps.map((a) => (
          <Button key={a.app} variant="outline" className="gap-2" onClick={() => void open(a)} disabled={!!opening}>
            {opening === a.app ? <Loader2 className="h-4 w-4 animate-spin" /> : <ExternalLink className="h-4 w-4" />}
            Ouvrir {a.name}
          </Button>
        ))}
      </CardContent>
    </Card>
  );
}

export default MyAppsCard;
