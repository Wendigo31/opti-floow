/** Choix de la langue du logiciel (recharge la page). Fichier IDENTIQUE dans les 3 logiciels. */
import { Globe } from 'lucide-react';
import { LANGS, getLang, setLang, t, type Lang } from '@/lib/i18n';

export function LanguageSelect({ compact = false }: { compact?: boolean }) {
  return (
    <label className="inline-flex items-center gap-2 text-sm">
      <Globe className="h-4 w-4 text-muted-foreground" aria-hidden />
      {!compact && <span className="text-muted-foreground">{t('Langue')}</span>}
      <select
        className="h-9 rounded-md border bg-background px-2 text-sm"
        value={getLang()}
        aria-label={t('Langue')}
        onChange={(e) => setLang(e.target.value as Lang)}
      >
        {LANGS.map((l) => <option key={l.code} value={l.code}>{l.flag} {l.label}</option>)}
      </select>
    </label>
  );
}

export default LanguageSelect;
