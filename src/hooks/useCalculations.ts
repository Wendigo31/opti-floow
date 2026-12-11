import { useMemo } from 'react';
import { activeFleetSize } from '@/lib/fleetSize';
import type { Driver, FixedCharge, TripCalculation, VehicleParams, CostBreakdown, AppSettings } from '@/types';
import { priceForMargin } from '@/lib/marginPrice';

// Convert TTC to HT
const toHT = (amount: number, tvaRate: number, isHT: boolean): number => {
  if (isHT) return amount;
  return amount / (1 + tvaRate / 100);
};

export function useCalculations(
  trip: TripCalculation,
  vehicle: VehicleParams,
  selectedDrivers: Driver[],
  charges: FixedCharge[],
  settings: AppSettings
): CostBreakdown {
  return useMemo(() => {
    const tvaRate = settings.tvaRate || 20;

    // Variable costs (convert to HT if needed)
    const fuelPriceHT = toHT(vehicle.fuelPriceHT, tvaRate, vehicle.fuelPriceIsHT);
    const adBluePriceHT = toHT(vehicle.adBluePriceHT, tvaRate, vehicle.adBluePriceIsHT);
    const tollsHT = toHT(trip.tollCost, tvaRate, trip.tollIsHT);

    const fuelCost = (trip.distance / 100) * vehicle.fuelConsumption * fuelPriceHT;
    const adBlueCost = (trip.distance / 100) * vehicle.adBlueConsumption * adBluePriceHT;

    // Driver costs - sum of all selected drivers
    let driverCost = 0;
    let driverBonuses = 0;
    let driverAllowances = 0;
    for (const driver of selectedDrivers) {
      const isInterim = driver.contractType === 'interim';
      const isAutre = driver.contractType === 'autre';

      if (isAutre) {
        // "Autre" type drivers have no cost (planning-only)
        continue;
      }

      if (isInterim) {
        // Interim: hourly rate × coefficient × hours per day
        const interimRate = driver.interimHourlyRate || driver.hourlyRate || 0;
        const coefficient = driver.interimCoefficient || 1.85;
        const hoursPerDay = driver.hoursPerDay || 7;
        driverCost += interimRate * coefficient * hoursPerDay;
        // Interim drivers typically only have meal allowance
        driverAllowances += (driver.mealAllowance || 0);
      } else {
        // CDI/CDD/Joker: Base daily employer cost
        const monthlyEmployerCost = driver.baseSalary * (1 + driver.patronalCharges / 100);
        const dailyRate = monthlyEmployerCost / driver.workingDaysPerMonth;
        driverCost += dailyRate;

        // Bonuses (night, sunday, seniority) prorated daily
        const monthlyBonuses = (driver.nightBonus || 0) + (driver.sundayBonus || 0) + (driver.seniorityBonus || 0);
        driverBonuses += monthlyBonuses / driver.workingDaysPerMonth;

        // Allowances per day (meal + overnight)
        driverAllowances += (driver.mealAllowance || 0) + (driver.overnightAllowance || 0);
      }
    }

    // Structure costs (fixed charges spread over one trip) - convert to HT
    const dailyCharges = charges.reduce((total, charge) => {
      const amountHT = toHT(charge.amount, tvaRate, charge.isHT);
      let dailyAmount = 0;
      switch (charge.periodicity) {
        case 'yearly':
          dailyAmount = amountHT / settings.workingDaysPerYear;
          break;
        case 'monthly':
          dailyAmount = amountHT / settings.workingDaysPerMonth;
          break;
        case 'daily':
          dailyAmount = amountHT;
          break;
      }
      return total + dailyAmount;
    }, 0);
    // Part d'un véhicule de la flotte : les charges du jour sont réparties entre les tournées.
    const structureCost = dailyCharges / activeFleetSize();

    // Total calculations (all in HT)
    const totalCost = fuelCost + adBlueCost + tollsHT + driverCost + driverBonuses + driverAllowances + structureCost;
    const costPerKm = trip.distance > 0 ? totalCost / trip.distance : 0;

    // Suggested price based on target margin
    const suggestedPrice = priceForMargin(totalCost, trip.targetMargin);
    const suggestedPricePerKm = trip.distance > 0 ? suggestedPrice / trip.distance : 0;

    // Revenue calculation based on pricing mode
    let revenue = 0;
    if (trip.pricingMode === 'km') {
      revenue = trip.pricePerKm * trip.distance;
    } else if (trip.pricingMode === 'fixed') {
      revenue = trip.fixedPrice;
    } else if (trip.pricingMode === 'hourly') {
      // Hourly pricing mode
      revenue = (trip.hourlyRate || 0) * (trip.estimatedHours || 0);
    } else if (trip.pricingMode === 'km_stops') {
      // Km + stops pricing mode
      revenue = (trip.pricePerKm * trip.distance) + ((trip.pricePerStop || 0) * (trip.numberOfStops || 0));
    } else {
      // Auto mode: use suggested price
      revenue = suggestedPrice;
    }

    // Profit calculation
    const profit = revenue - totalCost;
    const profitMargin = revenue > 0 ? (profit / revenue) * 100 : 0;

    return {
      fuel: fuelCost,
      adBlue: adBlueCost,
      tolls: tollsHT,
      driverCost,
      driverBonuses,
      driverAllowances,
      structureCost,
      vehicleCost: 0, // Vehicle costs are calculated separately in tour context
      trailerCost: 0, // Trailer costs are calculated separately in tour context
      totalCost,
      costPerKm,
      suggestedPrice,
      suggestedPricePerKm,
      revenue,
      profit,
      profitMargin,
    };
  }, [trip, vehicle, selectedDrivers, charges, settings]);
}
