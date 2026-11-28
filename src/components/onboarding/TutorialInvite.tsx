import { Sparkles, X } from 'lucide-react';
import { Button } from '@/components/ui/button';

/** Sur téléphone, la visite guidée n'occupe plus tout l'écran au premier lancement : on la propose. */
export const isSmallScreen = () => typeof window !== 'undefined' && window.innerWidth < 640;

export function TutorialInvite({ onStart, onDismiss }: { onStart: () => void; onDismiss: () => void }) {
  return (
    <div
      role="dialog"
      aria-label="Visite guidée"
      className="fixed inset-x-3 bottom-3 z-50 flex items-center gap-3 rounded-xl border bg-card p-3 shadow-lg"
      style={{ marginBottom: 'env(safe-area-inset-bottom)' }}
    >
      <Sparkles className="h-5 w-5 shrink-0 text-primary" />
      <p className="min-w-0 flex-1 text-sm">Nouveau ici ? Visite guidée en 1 minute.</p>
      <Button size="sm" onClick={onStart}>Voir</Button>
      <button type="button" onClick={onDismiss} aria-label="Plus tard" title="Plus tard" className="rounded-md p-1 text-muted-foreground hover:bg-muted">
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
