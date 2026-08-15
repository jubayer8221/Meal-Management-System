import { useState, type FormEvent } from 'react';
import { Settings, Save } from 'lucide-react';
import { useHostel } from '@/context/HostelContext';
import { supabase } from '@/lib/supabase';
import { PageHeader } from '@/components/ui';

export function SettingsPage() {
  const { hostel, membership, refresh } = useHostel();
  const [name, setName] = useState(hostel?.name ?? '');
  const [address, setAddress] = useState(hostel?.address ?? '');
  const [currency, setCurrency] = useState(hostel?.currency ?? 'USD');
  const [cycleStartDay, setCycleStartDay] = useState(hostel?.cycle_start_day ?? 1);
  const [guestMealRule, setGuestMealRule] = useState(hostel?.guest_meal_rule ?? 'host');
  const [maxMealsPerType, setMaxMealsPerType] = useState(hostel?.max_meals_per_type ?? 4);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!hostel || membership?.role !== 'admin') {
    return (
      <div className="animate-fade-in">
        <PageHeader title="Settings" />
        <div className="card p-8 text-center text-sm text-stone-400">
          Only admins can access hostel settings.
        </div>
      </div>
    );
  }

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);

    const { error } = await supabase
      .from('hostels')
      .update({
        name,
        address: address || null,
        currency,
        cycle_start_day: cycleStartDay,
        guest_meal_rule: guestMealRule,
        max_meals_per_type: maxMealsPerType,
      })
      .eq('id', hostel.id);

    if (error) {
      setError(error.message);
      setSaving(false);
    } else {
      setSaved(true);
      setSaving(false);
      await refresh();
      setTimeout(() => setSaved(false), 3000);
    }
  };

  return (
    <div className="animate-fade-in">
      <PageHeader title="Settings" subtitle="Configure your hostel preferences" />

      <form onSubmit={handleSave} className="card p-6 space-y-5 max-w-2xl">
        <div>
          <label className="label">Hostel name</label>
          <input type="text" value={name} onChange={(e) => setName(e.target.value)} required className="input" />
        </div>

        <div>
          <label className="label">Address</label>
          <input type="text" value={address} onChange={(e) => setAddress(e.target.value)} className="input" placeholder="123 Main St" />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="label">Currency</label>
            <select value={currency} onChange={(e) => setCurrency(e.target.value)} className="input">
              <option value="USD">USD ($)</option>
              <option value="EUR">EUR (€)</option>
              <option value="GBP">GBP (£)</option>
              <option value="INR">INR (₹)</option>
              <option value="BDT">BDT (৳)</option>
              <option value="PKR">PKR (₨)</option>
              <option value="AUD">AUD ($)</option>
              <option value="CAD">CAD ($)</option>
              <option value="JPY">JPY (¥)</option>
            </select>
          </div>
          <div>
            <label className="label">Cycle starts on day</label>
            <select value={cycleStartDay} onChange={(e) => setCycleStartDay(Number(e.target.value))} className="input">
              {[1, 5, 10, 15, 20, 25].map((d) => (
                <option key={d} value={d}>{d}th of month</option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="label">Guest meal rule</label>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setGuestMealRule('host')}
              className={`px-4 py-3 rounded-xl text-sm font-medium border text-left transition-colors ${
                guestMealRule === 'host'
                  ? 'border-green-500 bg-green-50 text-green-700'
                  : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-50'
              }`}
            >
              <div className="font-semibold">Count for host</div>
              <div className="text-xs mt-0.5 opacity-80">Guest meals add to the inviting member's consumption</div>
            </button>
            <button
              type="button"
              onClick={() => setGuestMealRule('split')}
              className={`px-4 py-3 rounded-xl text-sm font-medium border text-left transition-colors ${
                guestMealRule === 'split'
                  ? 'border-green-500 bg-green-50 text-green-700'
                  : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-50'
              }`}
            >
              <div className="font-semibold">Split hostel-wide</div>
              <div className="text-xs mt-0.5 opacity-80">Guest meals spread across everyone's cost</div>
            </button>
          </div>
        </div>

        <div>
          <label className="label">Max meals per type per day</label>
          <input
            type="number"
            min={1}
            max={10}
            value={maxMealsPerType}
            onChange={(e) => setMaxMealsPerType(Math.max(1, Number(e.target.value)))}
            className="input"
          />
          <p className="text-xs text-stone-400 mt-1">Prevents accidental over-logging that could skew the average</p>
        </div>

        {error && (
          <div className="text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2 animate-fade-in">
            {error}
          </div>
        )}

        {saved && (
          <div className="text-sm text-green-600 bg-green-50 rounded-lg px-3 py-2 animate-fade-in">
            Settings saved successfully!
          </div>
        )}

        <button type="submit" disabled={saving} className="btn-primary">
          <Save size={18} /> {saving ? 'Saving...' : 'Save settings'}
        </button>
      </form>
    </div>
  );
}
