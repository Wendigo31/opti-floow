import { supabase } from "@/integrations/supabase/client";
import { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Building2, Save, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { useLicense } from "@/hooks/useLicense";
import { InvoiceIssuer } from "@/lib/invoices";
import { t } from '@/lib/i18n';

interface IssuerCardProps {
  issuer: InvoiceIssuer;
  onSave: (issuer: InvoiceIssuer) => void;
}

export function IssuerCard({ issuer, onSave }: IssuerCardProps) {
  const { licenseData } = useLicense();
  const [form, setForm] = useState<InvoiceIssuer>(issuer);

  useEffect(() => {
    setForm(issuer);
  }, [issuer]);

  const set = <K extends keyof InvoiceIssuer>(key: K, value: InvoiceIssuer[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const prefill = async () => {
    // Téléphone et email de la société : lus sur la licence (ils n'étaient pas repris).
    let lic: { company_phone: string | null; company_email: string | null } | null = null;
    try {
      const { data: auth } = await supabase.auth.getUser();
      if (auth?.user) {
        const { data } = await supabase
          .from("licenses")
          .select("company_phone, company_email")
          .limit(1)
          .maybeSingle();
        lic = data as typeof lic;
      }
    } catch {
      lic = null;
    }
    setForm((prev) => ({
      ...prev,
      phone: lic?.company_phone || prev.phone,
      companyName: licenseData?.companyName || prev.companyName,
      siren: licenseData?.siren || prev.siren,
      addressStreet: licenseData?.address || prev.addressStreet,
      addressPostalCode: licenseData?.postalCode || prev.addressPostalCode,
      addressCity: licenseData?.city || prev.addressCity,
      email: lic?.company_email || licenseData?.email || prev.email,
    }));
    toast.success(t("Informations de la société reprises"));
  };

  const handleSave = () => {
    if (!form.companyName.trim()) {
      toast.error(t("La raison sociale est obligatoire"));
      return;
    }
    onSave(form);
    toast.success(t("Émetteur enregistré"));
  };

  return (
    <Card className="glass-card">
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Building2 className="h-5 w-5 text-primary" />
              {t("Émetteur des factures")}
            </CardTitle>
            <CardDescription>
              {t("Ces informations apparaissent en en-tête de chaque facture que vous éditez.")}
            </CardDescription>
          </div>
          <Button variant="outline" size="sm" onClick={prefill} className="gap-2">
            <Wand2 className="h-4 w-4" />
            {t("Reprendre ma fiche société")}
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="issuer-name">{t("Raison sociale *")}</Label>
            <Input
              id="issuer-name"
              value={form.companyName}
              onChange={(e) => set("companyName", e.target.value)}
              placeholder={t("Transports Dupont")}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="issuer-form">{t("Forme juridique")}</Label>
            <Input
              id="issuer-form"
              value={form.legalForm}
              onChange={(e) => set("legalForm", e.target.value)}
              placeholder={t("SASU")}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="issuer-siren">{t("SIREN / SIRET")}</Label>
            <Input
              id="issuer-siren"
              value={form.siren}
              onChange={(e) => set("siren", e.target.value)}
              placeholder="123 456 789"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="issuer-vat">{t("N° TVA intracommunautaire")}</Label>
            <Input
              id="issuer-vat"
              value={form.vatNumber}
              onChange={(e) => set("vatNumber", e.target.value)}
              placeholder={t("FR12345678901")}
            />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="issuer-street">{t("Adresse")}</Label>
            <Input
              id="issuer-street"
              value={form.addressStreet}
              onChange={(e) => set("addressStreet", e.target.value)}
              placeholder={t("12 rue des Transporteurs")}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="issuer-zip">{t("Code postal")}</Label>
            <Input
              id="issuer-zip"
              value={form.addressPostalCode}
              onChange={(e) => set("addressPostalCode", e.target.value)}
              placeholder="75011"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="issuer-city">{t("Ville")}</Label>
            <Input
              id="issuer-city"
              value={form.addressCity}
              onChange={(e) => set("addressCity", e.target.value)}
              placeholder={t("Paris")}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="issuer-email">{t("Email")}</Label>
            <Input
              id="issuer-email"
              type="email"
              value={form.email}
              onChange={(e) => set("email", e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="issuer-phone">{t("Téléphone")}</Label>
            <Input
              id="issuer-phone"
              value={form.phone}
              onChange={(e) => set("phone", e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="issuer-iban">{t("IBAN")}</Label>
            <Input
              id="issuer-iban"
              value={form.iban}
              onChange={(e) => set("iban", e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="issuer-bic">{t("BIC")}</Label>
            <Input id="issuer-bic" value={form.bic} onChange={(e) => set("bic", e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="issuer-terms">{t("Délai de paiement (jours)")}</Label>
            <Input
              id="issuer-terms"
              type="number"
              min={0}
              value={form.paymentTermsDays}
              onChange={(e) => set("paymentTermsDays", Number(e.target.value))}
            />
          </div>
        </div>

        <label className="flex items-start gap-3 rounded-md border p-3 text-sm">
          <Switch
            checked={!!form.vatOnDebits}
            onCheckedChange={(v) => set("vatOnDebits", v)}
            aria-label={t("Option pour le paiement de la TVA d'après les débits")}
          />
          <span>
            {t("Option pour le paiement de la TVA d'après les débits")}
            <span className="block text-xs text-muted-foreground">
              {t("À cocher seulement si votre société a choisi cette option auprès des impôts : la mention est alors obligatoire sur chaque facture (depuis le 1er septembre 2026). Par défaut, le transport paie la TVA à l'encaissement.")}
            </span>
          </span>
        </label>

        <div className="space-y-2">
          <Label htmlFor="issuer-footer">{t("Mentions de bas de facture")}</Label>
          <Textarea
            id="issuer-footer"
            rows={3}
            value={form.footerNote}
            onChange={(e) => set("footerNote", e.target.value)}
          />
        </div>

        <Button onClick={handleSave} className="gap-2">
          <Save className="h-4 w-4" />
          {t("Enregistrer l'émetteur")}
        </Button>
      </CardContent>
    </Card>
  );
}
