import { priceForMargin } from '@/lib/marginPrice';

/**
 * Prix de devis : marge sur le prix de vente (prix = coût / (1 − marge)), comme le Calculateur.
 * 15 % de marge = 15 % du prix HT reste après le coût de revient.
 */
export function computeQuotePrices(totalCost: number, marginPercent: number, tvaRate: number) {
  const round = (n: number) => Math.round(n * 100) / 100;
  const priceHT = round(priceForMargin(totalCost || 0, marginPercent || 0));
  const priceTTC = round(priceHT * (1 + (tvaRate || 0) / 100));
  return { priceHT, priceTTC };
}
