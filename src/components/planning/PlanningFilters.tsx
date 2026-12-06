import { clientLabel } from '@/lib/clientLabel';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { Button } from '@/components/ui/button';
import { Filter, X } from 'lucide-react';
import type { ClientWithCreator } from '@/hooks/useClients';
import { t } from '@/lib/i18n';

interface PlanningFiltersProps {
  sectorManagers: string[];
  clients: ClientWithCreator[];
  days: string[];
  selectedSector: string | null;
  selectedClient: string | null;
  selectedDay: string | null;
  onSectorChange: (v: string | null) => void;
  onClientChange: (v: string | null) => void;
  onDayChange: (v: string | null) => void;
}

export function PlanningFilters({
  sectorManagers,
  clients,
  days,
  selectedSector,
  selectedClient,
  selectedDay,
  onSectorChange,
  onClientChange,
  onDayChange,
}: PlanningFiltersProps) {
  const hasFilter = selectedSector || selectedClient || selectedDay;

  return (
    <div className="flex items-center gap-2 flex-wrap">
      <Filter className="h-4 w-4 text-muted-foreground" />

      <SearchableSelect
        value={selectedSector || ''}
        onValueChange={v => onSectorChange(v || null)}
        options={sectorManagers.map(s => ({ value: s, label: s }))}
        placeholder={t("Resp. secteur")}
        emptyLabel={t("Tous les resp.")}
        searchPlaceholder="Rechercher..."
        triggerClassName="w-[180px] h-8 text-xs"
      />

      <SearchableSelect
        value={selectedClient || ''}
        onValueChange={v => onClientChange(v || null)}
        options={clients.map(c => ({ value: c.id, label: clientLabel(c) }))}
        placeholder={t("Client")}
        emptyLabel={t("Tous les clients")}
        searchPlaceholder={t("Rechercher un client...")}
        triggerClassName="w-[180px] h-8 text-xs"
      />

      <Select value={selectedDay || '_all'} onValueChange={v => onDayChange(v === '_all' ? null : v)}>
        <SelectTrigger className="w-[160px] h-8 text-xs">
          <SelectValue placeholder={t("Jour")} />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="_all">{t("Tous les jours")}</SelectItem>
          {days.map(d => (
            <SelectItem key={d} value={d}>{d}</SelectItem>
          ))}
        </SelectContent>
      </Select>

      {hasFilter && (
        <Button variant="ghost" size="sm" className="h-8 gap-1 text-xs" onClick={() => { onSectorChange(null); onClientChange(null); onDayChange(null); }}>
          <X className="h-3 w-3" /> {t("Réinitialiser")}
        </Button>
      )}
    </div>
  );
}
