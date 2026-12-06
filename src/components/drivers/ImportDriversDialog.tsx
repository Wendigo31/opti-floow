import { useState, useRef } from 'react';
import { Upload, FileSpreadsheet, Check, AlertCircle, Loader2, User, Phone, Download, Moon, Sun } from 'lucide-react';
 import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
 import { Button } from '@/components/ui/button';
 import { Badge } from '@/components/ui/badge';
 import { ScrollArea } from '@/components/ui/scroll-area';
 import { parseExcelFile } from '@/utils/excelImport';
 import { parseDriversExcel, convertToDrivers, type ParsedDriverRow, type ExtendedParsedDriver } from '@/utils/driversExcelImport';
import { downloadDriversTemplate, downloadInterimDriversTemplate } from '@/utils/excelTemplates';
import { t } from '@/lib/i18n';
 
 interface ImportDriversDialogProps {
   open: boolean;
   onOpenChange: (open: boolean) => void;
   onImport: (drivers: ExtendedParsedDriver[]) => void;
 }
 
 export function ImportDriversDialog({
   open,
   onOpenChange,
   onImport,
 }: ImportDriversDialogProps) {
   const [file, setFile] = useState<File | null>(null);
   const [loading, setLoading] = useState(false);
   const [preview, setPreview] = useState<ParsedDriverRow[]>([]);
   const [error, setError] = useState<string | null>(null);
   const fileInputRef = useRef<HTMLInputElement>(null);

  const resetState = () => {
    setFile(null);
    setLoading(false);
    setPreview([]);
    setError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };
 
   const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
     const selectedFile = e.target.files?.[0];
     if (!selectedFile) return;

     setFile(selectedFile);
     setError(null);
     setLoading(true);

     try {
       const workbook = await parseExcelFile(selectedFile);
       const data = parseDriversExcel(workbook);
       
       if (data.length === 0) {
         setError(t("Aucun conducteur/chauffeur trouvé dans le fichier. Vérifiez que le fichier contient des lignes avec \"chauffeur\", \"conducteur\" ou \"routier\" dans la colonne fonction."));
         setPreview([]);
       } else {
         setPreview(data);
       }
     } catch (err) {
       console.error('Error parsing file:', err);
       setError(err instanceof Error ? err.message : t("Erreur de lecture du fichier"));
       setPreview([]);
     } finally {
       setLoading(false);
     }
   };
 
   const handleImport = () => {
     if (preview.length === 0) return;

     const drivers = convertToDrivers(preview);
     
     // Fire import and close dialog immediately — progress shown externally
     onImport(drivers);
     handleClose();
   };
 
    const handleClose = () => {
      resetState();
      onOpenChange(false);
    };
 
   const cdiCount = preview.filter(d => d.contractType === 'cdi' || d.contractType === 'cdd').length;
   const interimCount = preview.filter(d => d.contractType === 'interim').length;
 
   return (
      <Dialog
        open={open}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            handleClose();
          } else {
            onOpenChange(true);
          }
        }}
      >
       <DialogContent className="max-w-3xl max-h-[90vh] overflow-hidden flex flex-col">
         <DialogHeader>
           <DialogTitle className="flex items-center gap-2">
             <FileSpreadsheet className="w-5 h-5 text-primary" />
             {t("Importer des conducteurs depuis Excel")}
           </DialogTitle>
           <DialogDescription>
             {t("Importez votre liste du personnel. Le système détectera automatiquement les chauffeurs et leurs contrats.")}
           </DialogDescription>
         </DialogHeader>

         <div className="space-y-4 flex-1 overflow-hidden flex flex-col">
          {/* Download template button */}
          <div className="flex justify-end gap-2">
            <Button 
              variant="outline" 
              size="sm" 
              onClick={downloadDriversTemplate}
              className="gap-2"
            >
              <Download className="w-4 h-4" />
              {t("Modèle CDI/CDD")}
            </Button>
            <Button 
              variant="outline" 
              size="sm" 
              onClick={downloadInterimDriversTemplate}
              className="gap-2"
            >
              <Download className="w-4 h-4" />
              {t("Modèle Intérimaires")}
            </Button>
          </div>

           {/* Upload zone */}
           <div 
             className="border-2 border-dashed border-border rounded-lg p-6 text-center hover:border-primary/50 transition-colors cursor-pointer"
             onClick={() => fileInputRef.current?.click()}
           >
             <input
               ref={fileInputRef}
               type="file"
               accept=".xlsx,.xls,.csv"
               onChange={handleFileChange}
               className="hidden"
             />
             {loading ? (
               <Loader2 className="w-10 h-10 mx-auto mb-3 text-primary animate-spin" />
             ) : (
               <Upload className="w-10 h-10 mx-auto mb-3 text-muted-foreground" />
             )}
             <p className="text-sm font-medium text-foreground">
               {file ? file.name : t("Cliquez pour sélectionner un fichier")}
             </p>
             <p className="text-xs text-muted-foreground mt-1">
               {t("Liste du personnel au format Excel (.xlsx, .xls)")}
             </p>
           </div>

           {/* Error */}
           {error && (
             <div className="flex items-start gap-2 p-3 bg-destructive/10 border border-destructive/30 rounded-lg text-destructive text-sm">
               <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
               <span>{error}</span>
             </div>
           )}

           {/* Preview */}
           {preview.length > 0 && (
             <div className="space-y-2 flex-1 overflow-hidden flex flex-col">
               <div className="flex items-center justify-between">
                 <div className="flex items-center gap-3">
                   <p className="text-sm font-medium">
                     {preview.length} {t("conducteur(s) trouvé(s)")}
                   </p>
                   <div className="flex gap-2">
                     <Badge variant="secondary">
                       CDI/CDD: {cdiCount}
                     </Badge>
                     <Badge variant="outline">
                       {t("Intérim:")} {interimCount}
                     </Badge>
                   </div>
                 </div>
                 <Badge variant="secondary" className="bg-success/20 text-success">
                   <Check className="w-3 h-3 mr-1" />
                   {t("Fichier valide")}
                 </Badge>
               </div>
               <ScrollArea className="flex-1 border rounded-lg">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/50 sticky top-0">
                      <tr>
                        <th className="text-left p-2">{t("Nom")}</th>
                        <th className="text-left p-2">{t("Téléphone")}</th>
                        <th className="text-left p-2">{t("Type")}</th>
                        <th className="text-left p-2">{t("Contrat")}</th>
                        <th className="text-left p-2">{t("Horaire")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {preview.map((driver, index) => (
                        <tr key={index} className="border-t border-border/50 hover:bg-muted/30">
                          <td className="p-2">
                            <div className="flex items-center gap-2">
                              <User className="w-4 h-4 text-muted-foreground" />
                              <span className="font-medium">{driver.name}</span>
                            </div>
                          </td>
                          <td className="p-2">
                            {driver.phone ? (
                              <div className="flex items-center gap-1 text-muted-foreground">
                                <Phone className="w-3 h-3" />
                                {driver.phone}
                              </div>
                            ) : (
                              <span className="text-muted-foreground">-</span>
                            )}
                          </td>
                          <td className="p-2">
                            {driver.driverCategory ? (
                              <Badge variant="secondary">{driver.driverCategory}</Badge>
                            ) : (
                              <span className="text-muted-foreground">-</span>
                            )}
                          </td>
                          <td className="p-2">
                            <Badge 
                              variant={driver.contractType === 'interim' ? 'outline' : 'secondary'}
                              className={driver.contractType === 'interim' ? 'border-orange-500 text-orange-600' : ''}
                            >
                              {driver.contractType.toUpperCase()}
                            </Badge>
                          </td>
                          <td className="p-2">
                            <div className="flex items-center gap-1 text-sm">
                              {driver.shiftType === 'nuit' ? (
                                <Badge variant="outline" className="border-indigo-500 text-indigo-600 gap-1">
                                  <Moon className="w-3 h-3" />
                                  {t("Nuit")}
                                </Badge>
                              ) : (
                                <Badge variant="secondary" className="gap-1">
                                  <Sun className="w-3 h-3" />
                                  {t("Jour")}
                                </Badge>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
               </ScrollArea>
             </div>
           )}
         </div>

         <DialogFooter>
           <Button variant="outline" onClick={handleClose}>
             {t("Annuler")}
           </Button>
           <Button 
             onClick={handleImport} 
             disabled={preview.length === 0}
           >
             <Upload className="w-4 h-4 mr-1" />
             Importer {preview.length > 0 && `(${preview.length})`}
           </Button>
         </DialogFooter>
       </DialogContent>
     </Dialog>
   );
 }
