/** Immobilisations de la société (table vehicle_downtimes). Fichier commun aux 3 logiciels. */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { VehicleDowntime } from '@/lib/downtimes';

export type DowntimeInput = Omit<VehicleDowntime, 'id' | 'license_id' | 'created_at'>;

type Res<T = unknown> = { data: T | null; error: { message: string } | null };
const table = () =>
  (supabase as unknown as { from: (t: string) => unknown }).from('vehicle_downtimes') as {
    select: (c: string) => { eq: (k: string, v: string) => { order: (c: string, o: { ascending: boolean }) => Promise<Res<VehicleDowntime[]>> } };
    insert: (v: Record<string, unknown>) => Promise<Res>;
    update: (v: Record<string, unknown>) => { eq: (k: string, v: string) => Promise<Res> };
    delete: () => { eq: (k: string, v: string) => Promise<Res> };
  };

export function useVehicleDowntimes(licenseId: string | null | undefined) {
  const qc = useQueryClient();
  const key = ['vehicle-downtimes', licenseId];
  const q = useQuery({
    queryKey: key,
    enabled: !!licenseId,
    staleTime: 30_000,
    queryFn: async (): Promise<{ rows: VehicleDowntime[]; available: boolean }> => {
      const { data, error } = await table().select('*').eq('license_id', licenseId as string).order('start_date', { ascending: false });
      // Table absente (base pas encore à jour) : l'écran s'affiche, la saisie attend.
      if (error) return { rows: [], available: false };
      return { rows: data ?? [], available: true };
    },
  });
  const refresh = () => qc.invalidateQueries({ queryKey: key });
  return {
    downtimes: q.data?.rows ?? [],
    available: q.data?.available ?? true,
    loading: q.isLoading,
    async add(d: DowntimeInput) {
      const { error } = await table().insert({ ...d, license_id: licenseId });
      if (error) throw new Error(error.message);
      await refresh();
    },
    async update(id: string, d: Partial<DowntimeInput>) {
      const { error } = await table().update({ ...d, updated_at: new Date().toISOString() }).eq('id', id);
      if (error) throw new Error(error.message);
      await refresh();
    },
    async remove(id: string) {
      const { error } = await table().delete().eq('id', id);
      if (error) throw new Error(error.message);
      await refresh();
    },
  };
}
