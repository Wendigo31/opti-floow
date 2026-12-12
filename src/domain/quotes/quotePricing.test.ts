import { describe, expect, it } from 'vitest';
import { computeQuotePrices } from './quotePricing';

describe('computeQuotePrices', () => {
  it('applique la marge sur le prix de vente, puis la TVA', () => {
    const { priceHT, priceTTC } = computeQuotePrices(1000, 20, 20);
    expect(priceHT).toBe(1250);
    expect(priceTTC).toBe(1500);
    expect((priceHT - 1000) / priceHT).toBeCloseTo(0.2, 6);
  });
  it('marge nulle : prix = coût', () => {
    expect(computeQuotePrices(500, 0, 20)).toEqual({ priceHT: 500, priceTTC: 600 });
  });
});
