import { describe, it, expect } from 'vitest';
import { priceForMargin } from './marginPrice';

describe('priceForMargin', () => {
  it('donne la marge visée sur le prix de vente', () => {
    const price = priceForMargin(264.66, 20);
    expect(price).toBeCloseTo(330.825, 3);
    expect((price - 264.66) / price).toBeCloseTo(0.2, 6);
  });
  it('0 % : prix = coût ; valeurs absurdes bornées', () => {
    expect(priceForMargin(100, 0)).toBe(100);
    expect(priceForMargin(100, -5)).toBe(100);
    expect(priceForMargin(100, 150)).toBeCloseTo(2000, 6);
  });
});
