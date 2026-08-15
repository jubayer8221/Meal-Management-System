import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { UtensilsCrossed, Plus, KeyRound } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useHostel } from '@/context/HostelContext';
import { supabase } from '@/lib/supabase';

export function OnboardingPage() {
  const { user } = useAuth();
  const { refresh } = useHostel();
  const navigate = useNavigate();
  const [mode, setMode] = useState<'choose' | 'create' | 'join'>('choose');

  // Create form state
  const [hostelName, setHostelName] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [cycleStartDay, setCycleStartDay] = useState(1);
  const [address, setAddress] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  // Join form state
  const [inviteCode, setInviteCode] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    setCreating(true);

    if (!user) {
      setCreateError('Not signed in');
      setCreating(false);
      return;
    }

    try {
      // Create the hostel
      const { data: hostel, error: hostelError } = await supabase
        .from('hostels')
        .insert({
          name: hostelName,
          currency,
          cycle_start_day: cycleStartDay,
          address: address || null,
        })
        .select()
        .single();

      if (hostelError) throw new Error(hostelError.message);
      if (!hostel) throw new Error('Failed to create hostel');

      // Create admin membership for the creator
      const { error: membershipError } = await supabase
        .from('memberships')
        .insert({
          hostel_id: hostel.id,
          user_id: user.id,
          role: 'admin',
          join_date: new Date().toISOString().slice(0, 10),
        });

      if (membershipError) throw new Error(membershipError.message);

      await refresh();
      navigate('/app');
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Failed to create hostel');
      setCreating(false);
    }
  };

  const handleJoin = async (e: FormEvent) => {
    e.preventDefault();
    setJoinError(null);
    setJoining(true);

    if (!user) {
      setJoinError('Not signed in');
      setJoining(false);
      return;
    }

    try {
      // Look up the invite code
      const { data: invite, error: inviteError } = await supabase
        .from('invite_codes')
        .select('*')
        .eq('code', inviteCode.trim().toUpperCase())
        .maybeSingle();

      if (inviteError) throw new Error(inviteError.message);
      if (!invite) {
        setJoinError('Invalid invite code');
        setJoining(false);
        return;
      }

      // Check expiry
      if (invite.expires_at && new Date(invite.expires_at) < new Date()) {
        setJoinError('This invite code has expired');
        setJoining(false);
        return;
      }

      // Check usage limit
      if (invite.max_uses > 0 && invite.uses >= invite.max_uses) {
        setJoinError('This invite code has reached its usage limit');
        setJoining(false);
        return;
      }

      // Check if already a member
      const { data: existing } = await supabase
        .from('memberships')
        .select('id')
        .eq('hostel_id', invite.hostel_id)
        .eq('user_id', user.id)
        .maybeSingle();

      if (existing) {
        setJoinError('You are already a member of this hostel');
        setJoining(false);
        return;
      }

      // Create membership
      const { error: membershipError } = await supabase
        .from('memberships')
        .insert({
          hostel_id: invite.hostel_id,
          user_id: user.id,
          role: 'member',
          join_date: new Date().toISOString().slice(0, 10),
        });

      if (membershipError) throw new Error(membershipError.message);

      // Increment uses
      await supabase
        .from('invite_codes')
        .update({ uses: invite.uses + 1 })
        .eq('id', invite.id);

      await refresh();
      navigate('/app');
    } catch (err) {
      setJoinError(err instanceof Error ? err.message : 'Failed to join hostel');
      setJoining(false);
    }
  };

  return (
    <div className="min-h-screen bg-stone-50 flex flex-col justify-center px-4 py-8">
      <div className="max-w-md w-full mx-auto">
        <div className="flex flex-col items-center mb-8">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-green-500 to-teal-600 flex items-center justify-center mb-3">
            <UtensilsCrossed size={28} className="text-white" />
          </div>
          <h1 className="text-2xl font-bold text-stone-900">Welcome to HostelMess</h1>
          <p className="text-sm text-stone-500 mt-1">Create a new hostel or join an existing one</p>
        </div>

        {mode === 'choose' && (
          <div className="space-y-3 animate-fade-in">
            <button
              onClick={() => setMode('create')}
              className="card p-5 w-full text-left hover:border-green-300 hover:shadow-md transition-all group"
            >
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-green-50 flex items-center justify-center group-hover:bg-green-100 transition-colors">
                  <Plus size={24} className="text-green-600" />
                </div>
                <div>
                  <div className="font-semibold text-stone-900">Create a new hostel</div>
                  <div className="text-sm text-stone-500">Set up a new group and invite members</div>
                </div>
              </div>
            </button>

            <button
              onClick={() => setMode('join')}
              className="card p-5 w-full text-left hover:border-sky-300 hover:shadow-md transition-all group"
            >
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-sky-50 flex items-center justify-center group-hover:bg-sky-100 transition-colors">
                  <KeyRound size={24} className="text-sky-600" />
                </div>
                <div>
                  <div className="font-semibold text-stone-900">Join with invite code</div>
                  <div className="text-sm text-stone-500">Enter a code from your hostel admin</div>
                </div>
              </div>
            </button>
          </div>
        )}

        {mode === 'create' && (
          <form onSubmit={handleCreate} className="card p-6 space-y-4 animate-fade-in">
            <button type="button" onClick={() => setMode('choose')} className="btn-ghost -ml-2">
              Back
            </button>

            <div>
              <label className="label">Hostel name</label>
              <input
                type="text"
                value={hostelName}
                onChange={(e) => setHostelName(e.target.value)}
                required
                className="input"
                placeholder="Apartment 4B"
              />
            </div>

            <div>
              <label className="label">Address (optional)</label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="input"
                placeholder="123 Main St, City"
              />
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

            {createError && (
              <div className="text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2 animate-fade-in">
                {createError}
              </div>
            )}

            <button type="submit" disabled={creating} className="btn-primary w-full">
              {creating ? 'Creating...' : 'Create hostel'}
            </button>
          </form>
        )}

        {mode === 'join' && (
          <form onSubmit={handleJoin} className="card p-6 space-y-4 animate-fade-in">
            <button type="button" onClick={() => setMode('choose')} className="btn-ghost -ml-2">
              Back
            </button>

            <div>
              <label className="label">Invite code</label>
              <input
                type="text"
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value)}
                required
                className="input uppercase tracking-widest text-center text-lg font-mono"
                placeholder="ABCD1234"
                maxLength={12}
              />
            </div>

            {joinError && (
              <div className="text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2 animate-fade-in">
                {joinError}
              </div>
            )}

            <button type="submit" disabled={joining} className="btn-primary w-full">
              {joining ? 'Joining...' : 'Join hostel'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
