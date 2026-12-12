import { describe, it, expect } from 'vitest';
import { estimateQuote } from './quoteEstimate';

const base = {
  distance: 100, tollCost: 50, selectedDrivers: [], selectedVehicles: [], selectedTrailer: null,
  charges: [{ id: 'c', name: 'Loyer', amount: 2200, isHT: true, periodicity: 'monthly', category: 'other' }],
  settings: { tvaRate: 20, workingDaysPerMonth: 22, workingDaysPerYear: 264 },
  appVehicleParams: { fuelConsumption: 30, fuelPriceHT: 2, fuelPriceIsHT: true, adBlueConsumption: 0, adBluePriceHT: 0, adBluePriceIsHT: true },
} as any;

describe('estimateQuote', () => {
  it('coût réel = carburant + péages + charges fixes, puis marge et TVA', () => {
    // carburant 60 + péages 50 + charges 100 = 210 ; marge 10 % du prix de vente → 233,33 HT ; TVA 20 % → 280 TTC
    const e = estimateQuote(base, 10, 20);
    expect(e.cost.totalCost).toBeCloseTo(210);
    expect(e.priceHT).toBe(233.33);
    expect(e.marginAmount).toBe(23.33);
    expect(e.priceTTC).toBe(280);
    expect(e.tvaAmount).toBe(46.67);
  });
});
