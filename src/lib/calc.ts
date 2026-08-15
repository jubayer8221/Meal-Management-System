import { roundCurrency } from './format';
import type { MealLog, Purchase, Settlement, Membership, GuestMealRule } from './types';

export interface MemberBalance {
  userId: string;
  mealsEaten: number;
  contribution: number;
  consumptionCost: number;
  balance: number;
  netSettled: number;
  finalBalance: number;
}

export interface CycleCalculation {
  totalMeals: number;
  totalExpenses: number;
  costPerMeal: number | null;
  balances: MemberBalance[];
}

/**
 * Calculate the cycle boundaries for a given reference date and cycle start day.
 * Returns { startDate, endDate } as ISO date strings (YYYY-MM-DD).
 */
export function getCycleBoundaries(
  cycleStartDay: number,
  referenceDate: Date
): { startDate: string; endDate: string } {
  const year = referenceDate.getFullYear();
  const month = referenceDate.getMonth();
  const day = referenceDate.getDate();

  let startYear = year;
  let startMonth = month;

  if (day < cycleStartDay) {
    startMonth -= 1;
    if (startMonth < 0) {
      startMonth = 11;
      startYear -= 1;
    }
  }

  const startDate = new Date(startYear, startMonth, cycleStartDay);
  const endMonth = startMonth + 1;
  const endYear = endMonth > 11 ? startYear + 1 : startYear;
  const actualEndMonth = endMonth > 11 ? 0 : endMonth;
  const endDate = new Date(endYear, actualEndMonth, cycleStartDay);
  endDate.setDate(endDate.getDate() - 1);

  return {
    startDate: toISODate(startDate),
    endDate: toISODate(endDate),
  };
}

function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Check if a date falls within a membership's active window.
 * Mid-cycle joiners: only count meals/contributions from their join date onward.
 * Mid-cycle leavers: only count up to their leave date.
 */
function isWithinMembership(
  dateStr: string,
  membership: Membership
): boolean {
  const date = new Date(dateStr + 'T00:00:00');
  const joinDate = new Date(membership.join_date + 'T00:00:00');

  if (date < joinDate) return false;

  if (membership.leave_date) {
    const leaveDate = new Date(membership.leave_date + 'T00:00:00');
    if (date > leaveDate) return false;
  }

  return true;
}

/**
 * Core calculation engine for a cycle.
 *
 * Rules (per spec §5.5):
 * - costPerMeal = totalExpenses / totalMeals (only approved purchases, only meals within membership window)
 * - consumptionCost = memberMeals × costPerMeal
 * - balance = contribution − consumptionCost
 * - Guest meals: if rule is 'host', guest meal counts toward the eater's consumption;
 *   if 'split', guest meals are added to total hostel meals (spread across everyone).
 * - Zero-meal edge case: costPerMeal is null, show "no meals logged yet"
 * - Rounding: round to 2 decimals, half-up, applied before display
 */
export function calculateCycle(
  meals: MealLog[],
  purchases: Purchase[],
  settlements: Settlement[],
  memberships: Membership[],
  guestMealRule: GuestMealRule
): CycleCalculation {
  const activeMembers = memberships.filter((m) => m.is_active);

  // Filter to approved purchases only
  const approvedPurchases = purchases.filter((p) => p.status === 'approved');
  const totalExpenses = roundCurrency(
    approvedPurchases.reduce((sum, p) => sum + Number(p.amount), 0)
  );

  // Calculate total meals, handling guest meal rule
  let totalMeals = 0;
  const memberMealCounts = new Map<string, number>();

  for (const meal of meals) {
    const membership = activeMembers.find((m) => m.user_id === meal.user_id);
    if (!membership) continue;
    if (!isWithinMembership(meal.meal_date, membership)) continue;

    if (meal.is_guest && guestMealRule === 'split') {
      // Split: guest meals go into the total pool but not attributed to any individual
      totalMeals += meal.count;
    } else {
      // Host rule: guest meals count toward the eater's consumption
      totalMeals += meal.count;
      memberMealCounts.set(
        meal.user_id,
        (memberMealCounts.get(meal.user_id) || 0) + meal.count
      );
    }
  }

  // For 'split' rule, non-guest meals still get attributed to individuals
  if (guestMealRule === 'split') {
    for (const meal of meals) {
      if (meal.is_guest) continue;
      const membership = activeMembers.find((m) => m.user_id === meal.user_id);
      if (!membership) continue;
      if (!isWithinMembership(meal.meal_date, membership)) continue;
      memberMealCounts.set(
        meal.user_id,
        (memberMealCounts.get(meal.user_id) || 0) + meal.count
      );
    }
  }

  const costPerMeal = totalMeals > 0 ? roundCurrency(totalExpenses / totalMeals) : null;

  // Calculate per-member balances
  const balances: MemberBalance[] = activeMembers.map((membership) => {
    const userId = membership.user_id;
    const mealsEaten = memberMealCounts.get(userId) || 0;

    // Contribution: sum of approved purchases where this member is the payer,
    // filtered to their membership window
    const contribution = roundCurrency(
      approvedPurchases
        .filter((p) => p.payer_id === userId && isWithinMembership(p.purchase_date, membership))
        .reduce((sum, p) => sum + Number(p.amount), 0)
    );

    const consumptionCost = costPerMeal !== null ? roundCurrency(mealsEaten * costPerMeal) : 0;
    const rawBalance = roundCurrency(contribution - consumptionCost);

    // Net settled: sum of settlements where this user paid (negative) or received (positive)
    const sentSettlements = settlements
      .filter((s) => s.from_user_id === userId && s.status === 'paid')
      .reduce((sum, s) => sum + Number(s.amount), 0);
    const receivedSettlements = settlements
      .filter((s) => s.to_user_id === userId && s.status === 'paid')
      .reduce((sum, s) => sum + Number(s.amount), 0);
    const netSettled = roundCurrency(receivedSettlements - sentSettlements);

    const finalBalance = roundCurrency(rawBalance + netSettled);

    return {
      userId,
      mealsEaten,
      contribution,
      consumptionCost,
      balance: rawBalance,
      netSettled,
      finalBalance,
    };
  });

  return {
    totalMeals,
    totalExpenses,
    costPerMeal,
    balances,
  };
}

export interface SettlementSuggestion {
  from: string;
  to: string;
  amount: number;
}

/**
 * Greedy min-cash-flow algorithm (per spec §5.6):
 * Repeatedly match the largest creditor with the largest debtor.
 * Returns a minimal set of transactions to settle all balances.
 */
export function suggestSettlements(balances: MemberBalance[]): SettlementSuggestion[] {
  // Use finalBalance (balance + netSettled) to compute remaining debts
  const creditors: { userId: string; amount: number }[] = [];
  const debtors: { userId: string; amount: number }[] = [];

  for (const b of balances) {
    const rounded = roundCurrency(b.finalBalance);
    if (rounded > 0.01) {
      creditors.push({ userId: b.userId, amount: rounded });
    } else if (rounded < -0.01) {
      debtors.push({ userId: b.userId, amount: -rounded });
    }
  }

  const suggestions: SettlementSuggestion[] = [];

  while (creditors.length > 0 && debtors.length > 0) {
    creditors.sort((a, b) => b.amount - a.amount);
    debtors.sort((a, b) => b.amount - a.amount);

    const creditor = creditors[0];
    const debtor = debtors[0];

    const transferAmount = roundCurrency(Math.min(creditor.amount, debtor.amount));

    suggestions.push({
      from: debtor.userId,
      to: creditor.userId,
      amount: transferAmount,
    });

    creditor.amount = roundCurrency(creditor.amount - transferAmount);
    debtor.amount = roundCurrency(debtor.amount - transferAmount);

    if (creditor.amount < 0.01) creditors.shift();
    if (debtor.amount < 0.01) debtors.shift();
  }

  return suggestions;
}
