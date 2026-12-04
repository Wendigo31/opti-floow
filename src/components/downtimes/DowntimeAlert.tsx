import { Wrench } from 'lucide-react';
import { useVehicleDowntimes } from '@/hooks/useVehicleDowntimes';
import { overlaps, periodText, reasonLabel } from '@/lib/downtimes';
import { t } from '@/lib/i18n';

/**
 * Planning : véhicules et remorques immobilisés sur la période affichée (Gestion de parc › Immobilisations).
 * Fichier commun aux 3 logiciels.
 */
export function DowntimeAlert({ licenseId, from, to, labels }: {
  licenseId: string | null | undefined;
  from: string;
  to?: string;
  /** Nom actuel des véhicules (sinon : nom enregistré avec l'immobilisation). */
  labels?: Map<string, string>;
}) {
  const { downtimes } = useVehicleDowntimes(licenseId);
  const list = downtimes.filter((d) => overlaps(d, from, to ?? from));
  if (!list.length) return null;
  return (
    <div className="rounded-lg border border-red-500/30 bg-red-500/5 p-3 text-sm">
      <p className="mb-1 flex items-center gap-2 font-medium text-red-700 dark:text-red-300">
        <Wrench className="h-4 w-4" /> {list.length === 1 ? t("1 véhicule immobilisé sur la période") : `${list.length} ${t("véhicules immobilisés sur la période")}`}
      </p>
      <ul className="space-y-0.5">
        {list.map((d) => (
          <li key={d.id}>
            <span className="font-medium">{labels?.get(d.asset_id) ?? d.asset_label ?? '—'}</span>
            {' · '}{t(reasonLabel(d.reason))}{' · '}{periodText(d)}{d.info ? ` · ${d.info}` : ''}
          </li>
        ))}
      </ul>
    </div>
  );
}
