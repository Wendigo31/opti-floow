/**
 * Prix de vente HT qui donne exactement la marge visée sur le prix de vente
 * (marge = (prix − coût) / prix), la même marge que celle affichée en « Marge réelle ».
 * Avant, le prix était coût × (1 + marge) : une marge visée de 20 % donnait 16,7 % réels.
 */
export function priceForMargin(totalCost: number, marginPercent: number): number {
  const m = Math.min(Math.max(Number(marginPercent) || 0, 0), 95) / 100;
  return (Number(totalCost) || 0) / (1 - m);
}
