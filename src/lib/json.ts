import type { Json } from '@/integrations/supabase/types';

/**
 * Passage entre les colonnes JSON de la base et les types de l'appli.
 * La forme d'un JSON n'est pas vérifiée par la base : c'est l'appli qui l'écrit et la relit,
 * ces deux fonctions marquent ce passage à un seul endroit (au lieu de `as any`).
 */
export const asJson = <T>(value: T): Json => value as unknown as Json;
export const fromJson = <T>(value: Json | null | undefined): T => value as unknown as T;
/** Ligne lue en base → type de l'appli (colonnes JSON comprises). */
export const asRow = <T>(row: unknown): T => row as T;
