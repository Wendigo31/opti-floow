/** Dernier indice CNR gazole publié. Fichier IDENTIQUE dans les 3 logiciels (src/hooks/useCnrIndex.ts). */
import { useQuery } from '@tanstack/react-query';
import { fetchCnrIndices, latestCnr, type CnrSeries, type CnrLatest } from '@/lib/cnrIndices';

export function useCnrIndex(series: CnrSeries = 'trm'): { latest: CnrLatest | null; isLoading: boolean } {
  const q = useQuery({
    queryKey: ['cnr-gazole-indices'],
    queryFn: () => fetchCnrIndices(),
    staleTime: 6 * 60 * 60 * 1000,
    retry: 1,
  });
  return { latest: latestCnr(q.data, series), isLoading: q.isLoading };
}
