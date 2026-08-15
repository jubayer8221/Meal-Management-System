import { useEffect, useState, useCallback } from 'react';
import { Scale, Plus, Trash2, Check } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useHostel } from '@/context/HostelContext';
import { supabase } from '@/lib/supabase';
import { PageHeader, EmptyState, ConfirmDialog, StatCard } from '@/components/ui';
import { Avatar } from '@/components/Avatar';
import { formatDate, getDisplayName } from '@/lib/format';
import { Modal } from '@/components/Modal';
import { getCycleBoundaries, calculateCycle, suggestSettlements } from '@/lib/calc';
import type { MealLog, Purchase, Settlement, Profile } from '@/lib/types';

export function SettlementsPage() {
  const { user } = useAuth();
  const { hostel, membership, memberships } = useHostel();
  const [settlements, setSettlements] = useState<Settlement[]>([]);
  const [memberProfiles, setMemberProfiles] = useState<Map<string, Profile>>(new Map());
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Settlement | null>(null);

  // Form state
  const [fromUserId, setFromUserId] = useState('');
  const [toUserId, setToUserId] = useState('');
  const [amount, setAmount] = useState('');
  const [settlementDate, setSettlementDate] = useState(new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Calculation state
  const [meals, setMeals] = useState<MealLog[]>([]);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [suggestions, setSuggestions] = useState<{ from: string; to: string; amount: number }[]>([]);

  const loadData = useCallback(async () => {
    if (!hostel) return;
    const cycle = getCycleBoundaries(hostel.cycle_start_day, new Date());

    const [mealsRes, purchasesRes, settlementsRes] = await Promise.all([
      supabase.from('meal_logs').select('*').eq('hostel_id', hostel.id).gte('meal_date', cycle.startDate).lte('meal_date', cycle.endDate),
      supabase.from('purchases').select('*').eq('hostel_id', hostel.id).gte('purchase_date', cycle.startDate).lte('purchase_date', cycle.endDate),
      supabase.from('settlements').select('*').eq('hostel_id', hostel.id).order('settlement_date', { ascending: false }),
    ]);

    const mealData = (mealsRes.data as MealLog[]) || [];
    const purchaseData = (purchasesRes.data as Purchase[]) || [];
    const settlementData = (settlementsRes.data as Settlement[]) || [];

    setMeals(mealData);
    setPurchases(purchaseData);
    setSettlements(settlementData);

    const calc = calculateCycle(mealData, purchaseData, settlementData, memberships, hostel.guest_meal_rule);
    setSuggestions(suggestSettlements(calc.balances));
    setLoading(false);
  }, [hostel, memberships]);

  useEffect(() => {
    if (!hostel || !memberships.length) return;

    async function loadProfiles() {
      const userIds = memberships.map((m) => m.user_id);
      const { data } = await supabase
        .from('profiles')
        .select('id, email, full_name')
        .in('id', userIds);
      const map = new Map<string, Profile>();
      for (const p of (data as Profile[]) || []) map.set(p.id, p);
      setMemberProfiles(map);
    }

    loadData();
    loadProfiles();
  }, [hostel, memberships, loadData]);

  const handleSave = async () => {
    if (!hostel || !user) return;
    setSaving(true);
    setFormError(null);

    const amt = Number(amount);
    if (!amt || amt <= 0) {
      setFormError('Amount must be greater than zero');
      setSaving(false);
      return;
    }

    if (!fromUserId || !toUserId) {
      setFormError('Select who paid and who received');
      setSaving(false);
      return;
    }

    if (fromUserId === toUserId) {
      setFormError('Payer and recipient must be different');
      setSaving(false);
      return;
    }

    const { error } = await supabase.from('settlements').insert({
      hostel_id: hostel.id,
      from_user_id: fromUserId,
      to_user_id: toUserId,
      amount: Math.round(amt * 100) / 100,
      settlement_date: settlementDate,
      note: note.trim() || null,
      status: 'paid',
    });

    if (error) {
      setFormError(error.message);
      setSaving(false);
    } else {
      setShowModal(false);
      setAmount('');
      setNote('');
      setFromUserId('');
      setToUserId('');
      setFormError(null);
      await loadData();
    }
  };

  const handleDelete = async (settlement: Settlement) => {
    const { error } = await supabase.from('settlements').delete().eq('id', settlement.id);
    if (!error) await loadData();
  };

  const handleRecordSuggestion = async (s: { from: string; to: string; amount: number }) => {
    if (!hostel || !user) return;
    const { error } = await supabase.from('settlements').insert({
      hostel_id: hostel.id,
      from_user_id: s.from,
      to_user_id: s.to,
      amount: s.amount,
      settlement_date: new Date().toISOString().slice(0, 10),
      status: 'paid',
    });
    if (!error) await loadData();
  };

  if (loading) {
    return <div className="text-stone-400 text-sm py-20 text-center">Loading settlements...</div>;
  }

  if (!hostel) return null;

  const isAdmin = membership?.role === 'admin';

  return (
    <div className="animate-fade-in">
      <PageHeader
        title="Settlements"
        subtitle="Record payments and see who owes whom"
        action={
          <button onClick={() => setShowModal(true)} className="btn-primary">
            <Plus size={18} /> Record payment
          </button>
        }
      />

      {/* Suggestions */}
      {suggestions.length > 0 && (
        <div className="card p-5 mb-6 bg-amber-50/40 border-amber-200">
          <div className="flex items-center gap-2 mb-4">
            <Scale size={18} className="text-amber-600" />
            <h2 className="font-semibold text-stone-900">Suggested settlements</h2>
          </div>
          <div className="space-y-2">
            {suggestions.map((s, i) => {
              const fromProfile = memberProfiles.get(s.from);
              const toProfile = memberProfiles.get(s.to);
              return (
                <div key={i} className="flex items-center justify-between bg-white rounded-xl border border-stone-200 px-4 py-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <Avatar name={fromProfile?.full_name ?? null} email={fromProfile?.email ?? ''} size="sm" />
                    <div className="text-stone-400 px-1">→</div>
                    <Avatar name={toProfile?.full_name ?? null} email={toProfile?.email ?? ''} size="sm" />
                    <div className="min-w-0 ml-1">
                      <div className="text-sm font-medium text-stone-900 truncate">
                        {getDisplayName(fromProfile?.full_name ?? null, fromProfile?.email ?? '')}
                        <span className="text-stone-400 font-normal"> pays </span>
                        {getDisplayName(toProfile?.full_name ?? null, toProfile?.email ?? '')}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-sm font-semibold text-stone-900 tabular-nums">
                      {new Intl.NumberFormat('en-US', { style: 'currency', currency: hostel.currency }).format(s.amount)}
                    </span>
                    <button
                      onClick={() => handleRecordSuggestion(s)}
                      className="btn-ghost text-green-600 hover:bg-green-50"
                    >
                      <Check size={16} /> Record
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Settlement history */}
      {settlements.length === 0 ? (
        <EmptyState
          icon={Scale}
          title="No settlements recorded yet"
          description="When members pay each other to settle balances, the records will appear here."
        />
      ) : (
        <div className="card overflow-hidden">
          <div className="px-5 py-4 border-b border-stone-100">
            <h2 className="font-semibold text-stone-900">Payment history</h2>
          </div>
          <div className="divide-y divide-stone-100">
            {settlements.map((s) => {
              const fromProfile = memberProfiles.get(s.from_user_id);
              const toProfile = memberProfiles.get(s.to_user_id);
              const canDelete = isAdmin;
              return (
                <div key={s.id} className="flex items-center justify-between px-5 py-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar name={fromProfile?.full_name ?? null} email={fromProfile?.email ?? ''} size="sm" />
                    <span className="text-stone-400">→</span>
                    <Avatar name={toProfile?.full_name ?? null} email={toProfile?.email ?? ''} size="sm" />
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-stone-900 truncate">
                        {getDisplayName(fromProfile?.full_name ?? null, fromProfile?.email ?? '')}
                        <span className="text-stone-400 font-normal"> paid </span>
                        {getDisplayName(toProfile?.full_name ?? null, toProfile?.email ?? '')}
                      </div>
                      <div className="text-xs text-stone-400">{formatDate(s.settlement_date)}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-sm font-semibold text-green-600 tabular-nums">
                      {new Intl.NumberFormat('en-US', { style: 'currency', currency: hostel.currency }).format(s.amount)}
                    </span>
                    {canDelete && (
                      <button
                        onClick={() => setDeleteTarget(s)}
                        className="p-2 rounded-lg text-stone-400 hover:bg-red-50 hover:text-red-600 transition-colors"
                      >
                        <Trash2 size={16} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Add settlement modal */}
      <Modal open={showModal} onClose={() => setShowModal(false)} title="Record a payment">
        <div className="space-y-4">
          <div>
            <label className="label">Who paid</label>
            <select value={fromUserId} onChange={(e) => setFromUserId(e.target.value)} className="input">
              <option value="">Select member...</option>
              {memberships.map((m) => {
                const p = memberProfiles.get(m.user_id);
                return (
                  <option key={m.user_id} value={m.user_id}>
                    {getDisplayName(p?.full_name ?? null, p?.email ?? '')}
                  </option>
                );
              })}
            </select>
          </div>

          <div>
            <label className="label">Who received</label>
            <select value={toUserId} onChange={(e) => setToUserId(e.target.value)} className="input">
              <option value="">Select member...</option>
              {memberships.map((m) => {
                const p = memberProfiles.get(m.user_id);
                return (
                  <option key={m.user_id} value={m.user_id}>
                    {getDisplayName(p?.full_name ?? null, p?.email ?? '')}
                  </option>
                );
              })}
            </select>
          </div>

          <div>
            <label className="label">Amount ({hostel.currency})</label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="input"
              placeholder="0.00"
            />
          </div>

          <div>
            <label className="label">Date</label>
            <input
              type="date"
              value={settlementDate}
              onChange={(e) => setSettlementDate(e.target.value)}
              className="input"
            />
          </div>

          <div>
            <label className="label">Note (optional)</label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="input"
              placeholder="Settling August balance"
            />
          </div>

          {formError && (
            <div className="text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2 animate-fade-in">
              {formError}
            </div>
          )}

          <button onClick={handleSave} disabled={saving} className="btn-primary w-full">
            {saving ? 'Saving...' : 'Record payment'}
          </button>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && handleDelete(deleteTarget)}
        title="Delete settlement?"
        message="This will remove the payment record and recalculate balances."
        confirmLabel="Delete"
      />
    </div>
  );
}
