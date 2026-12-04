import { DowntimesPanel } from '@/components/downtimes/DowntimesPanel';
import { useLicenseContext } from '@/context/LicenseContext';
import { useCloudVehicles } from '@/hooks/useCloudVehicles';
import { useCloudTrailers } from '@/hooks/useCloudTrailers';

/** Gestion de parc › Immobilisations. */
export default function Downtimes() {
  const { licenseId, userRole: role } = useLicenseContext();
  const { vehicles } = useCloudVehicles();
  const { trailers } = useCloudTrailers();
  const plate = (name: string, p?: string | null) => (p && !name.includes(p) ? `${name} (${p})` : name);
  const assets = [
    ...vehicles.filter((v) => v.isActive !== false).map((v) => ({ id: v.id, type: 'vehicle' as const, label: plate(v.name, v.licensePlate) })),
    ...trailers.filter((tr) => tr.isActive !== false).map((tr) => ({ id: tr.id, type: 'trailer' as const, label: plate(tr.name, tr.licensePlate) })),
  ];
  return <DowntimesPanel licenseId={licenseId} assets={assets} canEdit={!role || role === 'direction' || role === 'exploitation'} />;
}
