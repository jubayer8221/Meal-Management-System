import { useEffect, useState } from 'react';
import { UtensilsCrossed, ShoppingCart, Wallet, TrendingUp, Users } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useHostel } from '@/context/HostelContext';
import { supabase } from '@/lib/supabase';
import { StatCard, PageHeader } from '@/components/ui';
import { BalanceCard } from '@/components/Currency';
import { Avatar } from '@/components/Avatar';
import { getDisplayName } from '@/lib/format';
import { getCycleBoundaries, calculateCycle, suggestSettlements } from '@/lib/calc';
import type { MealLog, Purchase, Settlement, Membership, Profile } from '@/lib/types';

interface MemberWithProfile extends Membership {
  profile: Profile | null;
}

export function DashboardPage() {
  const { user } = useAuth();
  const { hostel, membership, memberships, loading } = useHostel();
  const [meals, setMeals] = useState<MealLog[]>([]);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [settlements, setSettlements] = useState<Settlement[]>([]);
  const [memberProfiles, setMemberProfiles] = useState<Map<string, Profile>>(new Map());
  const [calcLoading, setCalcLoading] = useState(true);

  const isAdmin = membership?.role === 'admin';

  useEffect(() => {
    if (!hostel || !memberships.length) return;

    setCalcLoading(true);
    const cycle = getCycleBoundaries(hostel.cycle_start_day, new Date());

    async function loadData() {
      const [mealsRes, purchasesRes, settlementsRes] = await Promise.all([
        supabase.from('meal_logs').select('*').eq('hostel_id', hostel!.id).gte('meal_date', cycle.startDate).lte('meal_date', cycle.endDate),
        supabase.from('purchases').select('*').eq('hostel_id', hostel!.id).gte('purchase_date', cycle.startDate).lte('purchase_date', cycle.endDate),
        supabase.from('settlements').select('*').eq('hostel_id', hostel!.id),
      ]);

      setMeals((mealsRes.data as MealLog[]) || []);
      setPurchases((purchasesRes.data as Purchase[]) || []);
      setSettlements((settlementsRes.data as Settlement[]) || []);

      // Fetch profiles for all members
      const userIds = memberships.map((m) => m.user_id);
      if (userIds.length > 0) {
        const { data: profilesData } = await supabase
          .from('profiles')
          .select('id, email, full_name')
          .in('id', userIds);

        const profileMap = new Map<string, Profile>();
        for (const p of (profilesData as Profile[]) || []) {
          profileMap.set(p.id, p);
        }
        setMemberProfiles(profileMap);
      }

      setCalcLoading(false);
    }

    loadData();
  }, [hostel, memberships]);

  if (loading || calcLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="text-stone-400 text-sm">Loading dashboard...</div>
      </div>
    );
  }

  if (!hostel) {
    return <div className="text-stone-400 text-sm py-20 text-center">No hostel found.</div>;
  }

  const calc = calculateCycle(meals, purchases, settlements, memberships, hostel.guest_meal_rule);
  const myBalance = calc.balances.find((b) => b.userId === user?.id);
  const suggestions = suggestSettlements(calc.balances);

  const cycle = getCycleBoundaries(hostel.cycle_start_day, new Date());

  return (
    <div className="animate-fade-in">
      <PageHeader
        title="Dashboard"
        subtitle={`Cycle: ${cycle.startDate} to ${cycle.endDate}`}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <BalanceCard
          amount={myBalance?.finalBalance ?? 0}
          currency={hostel.currency}
          label="Your balance"
        />
        <StatCard
          icon={UtensilsCrossed}
          label="Total meals"
          value={String(calc.totalMeals)}
          iconColor="text-amber-600"
          iconBg="bg-amber-50"
        />
        <StatCard
          icon={ShoppingCart}
          label="Total expenses"
          value={new Intl.NumberFormat('en-US', { style: 'currency', currency: hostel.currency }).format(calc.totalExpenses)}
          iconColor="text-sky-600"
          iconBg="bg-sky-50"
        />
        <StatCard
          icon={TrendingUp}
          label="Cost per meal"
          value={calc.costPerMeal !== null ? new Intl.NumberFormat('en-US', { style: 'currency', currency: hostel.currency }).format(calc.costPerMeal) : '—'}
          subtext={calc.totalMeals === 0 ? 'No meals logged yet' : undefined}
          iconColor="text-green-600"
          iconBg="bg-green-50"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Member balances table */}
        <div className="card overflow-hidden">
          <div className="px-5 py-4 border-b border-stone-100">
            <div className="flex items-center gap-2">
              <Users size={18} className="text-stone-400" />
              <h2 className="font-semibold text-stone-900">Member balances</h2>
            </div>
          </div>
          <div className="divide-y divide-stone-100">
            {calc.balances.map((b) => {
              const profile = memberProfiles.get(b.userId);
              const isMe = b.userId === user?.id;
              return (
                <div key={b.userId} className="flex items-center justify-between px-5 py-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar name={profile?.full_name ?? null} email={profile?.email ?? ''} size="sm" />
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-stone-900 truncate">
                        {getDisplayName(profile?.full_name ?? null, profile?.email ?? '')}
                        {isMe && <span className="text-green-600 ml-1.5">(you)</span>}
                      </div>
                      <div className="text-xs text-stone-400">{b.mealsEaten} meals</div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div
                      className={`text-sm font-semibold tabular-nums ${
                        b.finalBalance > 0.01 ? 'text-green-600' : b.finalBalance < -0.01 ? 'text-red-600' : 'text-stone-600'
                      }`}
                    >
                      {b.finalBalance > 0.01 ? '+' : ''}{new Intl.NumberFormat('en-US', { style: 'currency', currency: hostel.currency }).format(b.finalBalance)}
                    </div>
                    <div className="text-xs text-stone-400">
                      {new Intl.NumberFormat('en-US', { style: 'currency', currency: hostel.currency }).format(b.contribution)} contributed
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Settlement suggestions */}
        <div className="card overflow-hidden">
          <div className="px-5 py-4 border-b border-stone-100">
            <div className="flex items-center gap-2">
              <Wallet size={18} className="text-stone-400" />
              <h2 className="font-semibold text-stone-900">Suggested settlements</h2>
            </div>
          </div>
          {suggestions.length === 0 ? (
            <div className="px-5 py-12 text-center text-sm text-stone-400">
              Everyone is settled up!
            </div>
          ) : (
            <div className="divide-y divide-stone-100">
              {suggestions.map((s, i) => {
                const fromProfile = memberProfiles.get(s.from);
                const toProfile = memberProfiles.get(s.to);
                return (
                  <div key={i} className="flex items-center justify-between px-5 py-3">
                    <div className="flex items-center gap-2 min-w-0">
                      <Avatar name={fromProfile?.full_name ?? null} email={fromProfile?.email ?? ''} size="sm" />
                      <span className="text-stone-400 text-sm px-1">→</span>
                      <Avatar name={toProfile?.full_name ?? null} email={toProfile?.email ?? ''} size="sm" />
                      <div className="min-w-0 ml-1">
                        <div className="text-sm font-medium text-stone-900 truncate">
                          {getDisplayName(fromProfile?.full_name ?? null, fromProfile?.email ?? '')}
                        </div>
                        <div className="text-xs text-stone-400">pays {getDisplayName(toProfile?.full_name ?? null, toProfile?.email ?? '')}</div>
                      </div>
                    </div>
                    <div className="text-sm font-semibold text-stone-900 tabular-nums">
                      {new Intl.NumberFormat('en-US', { style: 'currency', currency: hostel.currency }).format(s.amount)}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {isAdmin && (
        <div className="mt-6 card p-5 bg-green-50/50 border-green-200">
          <div className="flex items-center gap-2 text-sm text-green-800">
            <Users size={16} />
            <span className="font-medium">Admin access</span>
            <span className="text-green-600">— you can manage members, settings, and invite codes.</span>
          </div>
        </div>
      )}
    </div>
  );
}
