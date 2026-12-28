import { de, enGB, es, fr, it, pl } from 'date-fns/locale';
import type { Locale } from 'date-fns';
import { getLang, type Lang } from './i18n';

const DATE_FNS_LOCALES: Record<Lang, Locale> = { fr, en: enGB, es, it, pl, de };

/** Langue des dates date-fns (format, formatDistance…) : celle choisie par l'utilisateur. Les documents restent en français. */
export const dfLocale = (): Locale => DATE_FNS_LOCALES[getLang()] ?? fr;
