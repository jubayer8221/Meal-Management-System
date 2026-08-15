import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { UtensilsCrossed, Plus, Trash2, Copy } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useHostel } from '@/context/HostelContext';
import { supabase } from '@/lib/supabase';
import { PageHeader, EmptyState, ConfirmDialog } from '@/components/ui';
import { MealTypeChip } from '@/components/StatusChip';
import { Avatar } from '@/components/Avatar';
import { formatDateShort, getDisplayName } from '@/lib/format';
import { getCycleBoundaries } from '@/lib/calc';
import { Modal } from '@/components/Modal';
import type { MealLog, MealType, Profile, MemberWithProfile } from '@/lib/types';

const mealTypes: { value: MealType; label: string; icon: string }[] = [
  { value: 'breakfast', label: 'Breakfast', icon: 'B' },
  { value: 'lunch', label: 'Lunch', icon: 'L' },
  { value: 'dinner', label: 'Dinner', icon: 'D' },
  { value: 'snack', label: 'Snack', icon: 'S' },
];

export function MealsPage() {
  const { user } = useAuth();
  const { hostel, membership, memberships } = useHostel();
  const navigate = useNavigate();
  const [meals, setMeals] = useState<MealLog[]>([]);
  const [memberProfiles, setMemberProfiles] = useState<Map<string, Profile>>(new Map());
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<MealLog | null>(null);

  // Add form state
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().slice(0, 10));
  const [selectedMealType, setSelectedMealType] = useState<MealType>('lunch');
  const [selectedUserId, setSelectedUserId] = useState<string>('');
  const [count, setCount] = useState(1);
  const [isGuest, setIsGuest] = useState(false);
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  const loadMeals = useCallback(async () => {
    if (!hostel) return;
    const cycle = getCycleBoundaries(hostel.cycle_start_day, new Date());
    const { data } = await supabase
      .from('meal_logs')
      .select('*')
      .eq('hostel_id', hostel.id)
      .gte('meal_date', cycle.startDate)
      .lte('meal_date', cycle.endDate)
      .order('meal_date', { ascending: false })
      .order('created_at', { ascending: false });

    setMeals((data as MealLog[]) || []);
    setLoading(false);
  }, [hostel]);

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

    loadMeals();
    loadProfiles();
  }, [hostel, memberships, loadMeals]);

  const handleAdd = async () => {
    if (!hostel || !user) return;
    setAdding(true);
    setAddError(null);

    const targetUserId = selectedUserId || user.id;

    // Validate max meals per type
    const existingForType = meals.filter(
      (m) => m.meal_date === selectedDate && m.meal_type === selectedMealType && m.user_id === targetUserId && !m.is_guest
    );
    const existingCount = existingForType.reduce((sum, m) => sum + m.count, 0);
    if (existingCount + count > hostel.max_meals_per_type) {
      setAddError(`Max ${hostel.max_meals_per_type} ${selectedMealType} meals per day allowed`);
      setAdding(false);
      return;
    }

    const { error } = await supabase.from('meal_logs').insert({
      hostel_id: hostel.id,
      user_id: targetUserId,
      meal_date: selectedDate,
      meal_type: selectedMealType,
      count,
      is_guest: isGuest,
    });

    if (error) {
      setAddError(error.message);
      setAdding(false);
    } else {
      setShowAddModal(false);
      setCount(1);
      setIsGuest(false);
      setAddError(null);
      await loadMeals();
    }
  };

  const handleDelete = async (meal: MealLog) => {
    const { error } = await supabase.from('meal_logs').delete().eq('id', meal.id);
    if (!error) await loadMeals();
  };

  const handleQuickLog = async (mealType: MealType) => {
    if (!hostel || !user) return;
    const today = new Date().toISOString().slice(0, 10);
    const existing = meals.filter(
      (m) => m.meal_date === today && m.meal_type === mealType && m.user_id === user.id && !m.is_guest
    );
    const existingCount = existing.reduce((sum, m) => sum + m.count, 0);
    if (existingCount >= hostel.max_meals_per_type) return;

    await supabase.from('meal_logs').insert({
      hostel_id: hostel.id,
      user_id: user.id,
      meal_date: today,
      meal_type: mealType,
      count: 1,
      is_guest: false,
    });
    await loadMeals();
  };

  if (loading) {
    return <div className="text-stone-400 text-sm py-20 text-center">Loading meals...</div>;
  }

  if (!hostel) {
    navigate('/onboarding');
    return null;
  }

  const today = new Date().toISOString().slice(0, 10);
  const todayMeals = meals.filter((m) => m.meal_date === today && m.user_id === user?.id && !m.is_guest);

  return (
    <div className="animate-fade-in">
      <PageHeader
        title="Meals"
        subtitle="Log what you ate and track meals across the hostel"
        action={
          <button onClick={() => setShowAddModal(true)} className="btn-primary">
            <Plus size={18} /> Log meal
          </button>
        }
      />

      {/* Quick log buttons */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
        {mealTypes.map((mt) => {
          const alreadyLogged = todayMeals.some((m) => m.meal_type === mt.value);
          const loggedCount = todayMeals
            .filter((m) => m.meal_type === mt.value)
            .reduce((sum, m) => sum + m.count, 0);
          return (
            <button
              key={mt.value}
              onClick={() => handleQuickLog(mt.value)}
              disabled={loggedCount >= hostel.max_meals_per_type}
              className={`card p-4 flex flex-col items-center gap-2 transition-all hover:shadow-md ${
                alreadyLogged ? 'border-green-300 bg-green-50/50' : 'hover:border-green-200'
              } disabled:opacity-50 disabled:cursor-not-allowed`}
            >
              <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm ${
                alreadyLogged ? 'bg-green-500 text-white' : 'bg-stone-100 text-stone-500'
              }`}>
                {mt.icon}
              </div>
              <div className="text-sm font-medium text-stone-700">{mt.label}</div>
              {loggedCount > 0 && (
                <div className="text-xs text-green-600 font-medium">{loggedCount} logged today</div>
              )}
            </button>
          );
        })}
      </div>

      {/* Meal history */}
      {meals.length === 0 ? (
        <EmptyState
          icon={UtensilsCrossed}
          title="No meals logged yet"
          description="Log your first meal using the quick buttons above or the Log meal button."
        />
      ) : (
        <div className="card overflow-hidden">
          <div className="px-5 py-4 border-b border-stone-100">
            <h2 className="font-semibold text-stone-900">Meal history this cycle</h2>
          </div>
          <div className="divide-y divide-stone-100">
            {meals.map((meal) => {
              const profile = memberProfiles.get(meal.user_id);
              const isMe = meal.user_id === user?.id;
              const canDelete = isMe || membership?.role === 'admin';
              return (
                <div key={meal.id} className="flex items-center justify-between px-5 py-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar name={profile?.full_name ?? null} email={profile?.email ?? ''} size="sm" />
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-stone-900 truncate">
                        {getDisplayName(profile?.full_name ?? null, profile?.email ?? '')}
                        {isMe && <span className="text-green-600 ml-1.5">(you)</span>}
                        {meal.is_guest && <span className="text-amber-600 ml-1.5 text-xs">(guest)</span>}
                      </div>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="text-xs text-stone-400">{formatDateShort(meal.meal_date)}</span>
                        <MealTypeChip mealType={meal.meal_type} />
                        {meal.count > 1 && <span className="text-xs text-stone-400">×{meal.count}</span>}
                      </div>
                    </div>
                  </div>
                  {canDelete && (
                    <button
                      onClick={() => setDeleteTarget(meal)}
                      className="p-2 rounded-lg text-stone-400 hover:bg-red-50 hover:text-red-600 transition-colors"
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Add meal modal */}
      <Modal open={showAddModal} onClose={() => setShowAddModal(false)} title="Log a meal">
        <div className="space-y-4">
          <div>
            <label className="label">Date</label>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="input"
            />
          </div>

          <div>
            <label className="label">Meal type</label>
            <div className="grid grid-cols-2 gap-2">
              {mealTypes.map((mt) => (
                <button
                  key={mt.value}
                  onClick={() => setSelectedMealType(mt.value)}
                  className={`px-4 py-2.5 rounded-xl text-sm font-medium border transition-colors ${
                    selectedMealType === mt.value
                      ? 'border-green-500 bg-green-50 text-green-700'
                      : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-50'
                  }`}
                >
                  {mt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="label">Who ate</label>
            <select
              value={selectedUserId}
              onChange={(e) => setSelectedUserId(e.target.value)}
              className="input"
            >
              <option value="">Yourself</option>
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

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label">Portions</label>
              <input
                type="number"
                min={1}
                max={hostel.max_meals_per_type}
                value={count}
                onChange={(e) => setCount(Math.max(1, Number(e.target.value)))}
                className="input"
              />
            </div>
            <div>
              <label className="label">Guest meal?</label>
              <button
                onClick={() => setIsGuest(!isGuest)}
                className={`input flex items-center justify-center text-sm font-medium ${
                  isGuest ? 'bg-amber-50 border-amber-300 text-amber-700' : ''
                }`}
              >
                {isGuest ? 'Yes' : 'No'}
              </button>
            </div>
          </div>

          {addError && (
            <div className="text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2 animate-fade-in">
              {addError}
            </div>
          )}

          <button onClick={handleAdd} disabled={adding} className="btn-primary w-full">
            {adding ? 'Logging...' : 'Log meal'}
          </button>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && handleDelete(deleteTarget)}
        title="Delete meal log?"
        message="This will remove the meal entry. This action cannot be undone."
        confirmLabel="Delete"
      />
    </div>
  );
}
