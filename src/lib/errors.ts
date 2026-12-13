/** Ce que l'on lit sur une erreur attrapée (Error, erreur Supabase, ou autre valeur). */
export type ErrorLike = { message?: string; name?: string; details?: string; hint?: string; code?: string };

/** Erreur attrapée (de type inconnu) → champs lisibles, sans `any`. */
export const asError = (e: unknown): ErrorLike =>
  e && typeof e === 'object' ? (e as ErrorLike) : { message: e == null ? undefined : String(e) };
