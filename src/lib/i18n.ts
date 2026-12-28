/**
 * Langues des logiciels (français, anglais, espagnol, italien, polonais, allemand). Les textes du code sont en
 * français : t("texte français") renvoie la traduction dans la langue choisie, ou le français
 * si elle manque encore (la traduction avance écran par écran).
 * Le choix est gardé sur l'appareil ; changer de langue recharge le logiciel, ce qui permet de
 * traduire aussi les textes calculés au chargement (menu, catalogues).
 * Fichier IDENTIQUE dans OptiFret, OptiFlow et OptiXpress ; les dictionnaires (src/i18n/*.ts)
 * sont propres à chaque logiciel.
 */
import { en } from '@/i18n/en';
import { es } from '@/i18n/es';
import { it } from '@/i18n/it';
import { pl } from '@/i18n/pl';
import { de } from '@/i18n/de';

export type Lang = 'fr' | 'en' | 'es' | 'it' | 'pl' | 'de';

export const LANGS: { code: Lang; label: string; flag: string }[] = [
  { code: 'fr', label: 'Français', flag: '🇫🇷' },
  { code: 'en', label: 'English', flag: '🇬🇧' },
  { code: 'es', label: 'Español', flag: '🇪🇸' },
  { code: 'it', label: 'Italiano', flag: '🇮🇹' },
  { code: 'pl', label: 'Polski', flag: '🇵🇱' },
  { code: 'de', label: 'Deutsch', flag: '🇩🇪' },
];

const STORAGE_KEY = 'opti_lang';
const DICTS: Record<Exclude<Lang, 'fr'>, Record<string, string>> = { en, es, it, pl, de };
const isLang = (v: unknown): v is Lang => v === 'fr' || v === 'en' || v === 'es' || v === 'it' || v === 'pl' || v === 'de';

function detect(): Lang {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (isLang(saved)) return saved;
  } catch {
    /* stockage indisponible */
  }
  // Par défaut le français (logiciels pensés pour la France) ; l'utilisateur choisit sa langue
  // dans Paramètres ou sur l'écran de connexion.
  return 'fr';
}

let current: Lang = detect();
if (typeof document !== 'undefined') document.documentElement.lang = current;

export const getLang = (): Lang => current;

/** Change la langue et recharge le logiciel. */
export function setLang(lang: Lang) {
  if (lang === current) return;
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    /* stockage indisponible */
  }
  current = lang;
  if (typeof window !== 'undefined') window.location.reload();
}

/** Traduit un texte français ; {0}, {1}… sont remplacés par les valeurs données. */
export function t(key: string, ...args: unknown[]): string {
  const s = current === 'fr' ? key : (DICTS[current][key] ?? key);
  return args.length ? s.replace(/\{(\d+)\}/g, (_, i: string) => String(args[Number(i)] ?? '')) : s;
}

const LOCALES: Record<Lang, string> = { fr: 'fr-FR', en: 'en-GB', es: 'es-ES', it: 'it-IT', pl: 'pl-PL', de: 'de-DE' };
/** Code de langue pour les dates et les nombres (toLocaleDateString, Intl…). */
export const dateLocale = (): string => LOCALES[current];

/** Pour les tests : force une langue sans recharger. */
export function __setLangForTests(lang: Lang) {
  current = lang;
}
