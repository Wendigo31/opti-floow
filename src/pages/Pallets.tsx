import { PalletsPanel } from '@/components/pallets/PalletsPanel';
import { useClients } from '@/hooks/useClients';
import { useLicenseContext } from '@/context/LicenseContext';
import { useCompanyData } from '@/hooks/useCompanyData';

/** Palettes échangées avec les donneurs d'ordre (Exploitation). */
export default function Pallets() {
  const { licenseId } = useLicenseContext();
  const { clients } = useClients();
  const { companyName } = useCompanyData();
  return <PalletsPanel licenseId={licenseId} clients={clients.map((c) => ({ id: c.id, name: c.company || c.name }))} company={{ name: companyName }} />;
}
