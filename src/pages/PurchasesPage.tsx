import { useEffect, useState, useCallback } from 'react';
import { ShoppingCart, Plus, Trash2, Pencil } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useHostel } from '@/context/HostelContext';
import { supabase } from '@/lib/supabase';
import { PageHeader, EmptyState, ConfirmDialog } from '@/components/ui';
import { StatusChip } from '@/components/StatusChip';
import { Avatar } from '@/components/Avatar';
import { formatDate, getDisplayName } from '@/lib/format';
import { Modal } from '@/components/Modal';
import type { Purchase, PurchaseCategory, Profile } from '@/lib/types';

const categories: { value: PurchaseCategory; label: string }[] = [
  { value: 'groceries', label: 'Groceries' },
  { value: 'utilities', label: 'Utilities' },
  { value: 'supplies', label: 'Supplies' },
  { value: 'other', label: 'Other' },
];

export function PurchasesPage() {
  const { user } = useAuth();
  const { hostel, membership, memberships } = useHostel();
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [memberProfiles, setMemberProfiles] = useState<Map<string, Profile>>(new Map());
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editTarget, setEditTarget] = useState<Purchase | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Purchase | null>(null);

  // Form state
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<PurchaseCategory>('groceries');
  const [payerId, setPayerId] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(new Date().toISOString().slice(0, 10));
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const loadPurchases = useCallback(async () => {
    if (!hostel) return;
    const { data } = await supabase
      .from('purchases')
      .select('*')
      .eq('hostel_id', hostel.id)
      .order('purchase_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(100);

    setPurchases((data as Purchase[]) || []);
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

    loadPurchases();
    loadProfiles();
  }, [hostel, memberships, loadPurchases]);

  const resetForm = () => {
    setAmount('');
    setDescription('');
    setCategory('groceries');
    setPayerId('');
    setPurchaseDate(new Date().toISOString().slice(0, 10));
    setFormError(null);
    setEditTarget(null);
  };

  const handleOpenAdd = () => {
    resetForm();
    setShowModal(true);
  };

  const handleOpenEdit = (purchase: Purchase) => {
    setEditTarget(purchase);
    setAmount(String(purchase.amount));
    setDescription(purchase.description);
    setCategory(purchase.category);
    setPayerId(purchase.payer_id);
    setPurchaseDate(purchase.purchase_date);
    setShowModal(true);
  };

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

    if (!description.trim()) {
      setFormError('Description is required');
      setSaving(false);
      return;
    }

    const payload = {
      hostel_id: hostel.id,
      payer_id: payerId || user.id,
      purchase_date: purchaseDate,
      amount: round2(amt),
      description: description.trim(),
      category,
      status: 'approved' as const,
    };

    if (editTarget) {
      const { error } = await supabase.from('purchases').update(payload).eq('id', editTarget.id);
      if (error) setFormError(error.message);
    } else {
      const { error } = await supabase.from('purchases').insert(payload);
      if (error) setFormError(error.message);
    }

    if (!formError) {
      setShowModal(false);
      resetForm();
      await loadPurchases();
    }
    setSaving(false);
  };

  const handleDelete = async (purchase: Purchase) => {
    const { error } = await supabase.from('purchases').delete().eq('id', purchase.id);
    if (!error) await loadPurchases();
  };

  if (loading) {
    return <div className="text-stone-400 text-sm py-20 text-center">Loading purchases...</div>;
  }

  if (!hostel) return null;

  return (
    <div className="animate-fade-in">
      <PageHeader
        title="Purchases"
        subtitle="Record grocery and expense purchases"
        action={
          <button onClick={handleOpenAdd} className="btn-primary">
            <Plus size={18} /> Add purchase
          </button>
        }
      />

      {purchases.length === 0 ? (
        <EmptyState
          icon={ShoppingCart}
          title="No purchases recorded yet"
          description="Add your first grocery or expense purchase to start tracking shared spending."
          action={
            <button onClick={handleOpenAdd} className="btn-primary">
              <Plus size={18} /> Add purchase
            </button>
          }
        />
      ) : (
        <div className="card overflow-hidden">
          <div className="divide-y divide-stone-100">
            {purchases.map((purchase) => {
              const profile = memberProfiles.get(purchase.payer_id);
              const isMe = purchase.payer_id === user?.id;
              const canEdit = isMe || membership?.role === 'admin';
              return (
                <div key={purchase.id} className="flex items-center justify-between px-5 py-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar name={profile?.full_name ?? null} email={profile?.email ?? ''} size="sm" />
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-stone-900 truncate">
                        {purchase.description}
                      </div>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="text-xs text-stone-400">{formatDate(purchase.purchase_date)}</span>
                        <span className="text-xs text-stone-400">·</span>
                        <span className="text-xs text-stone-500">
                          {getDisplayName(profile?.full_name ?? null, profile?.email ?? '')}
                          {isMe && <span className="text-green-600 ml-1">(you)</span>}
                        </span>
                        <span className="chip bg-stone-100 text-stone-500 capitalize">{purchase.category}</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right">
                      <div className="text-sm font-semibold text-stone-900 tabular-nums">
                        {new Intl.NumberFormat('en-US', { style: 'currency', currency: hostel.currency }).format(purchase.amount)}
                      </div>
                      <StatusChip status={purchase.status} />
                    </div>
                    {canEdit && (
                      <div className="flex gap-1">
                        <button
                          onClick={() => handleOpenEdit(purchase)}
                          className="p-2 rounded-lg text-stone-400 hover:bg-stone-100 hover:text-stone-600 transition-colors"
                        >
                          <Pencil size={16} />
                        </button>
                        <button
                          onClick={() => setDeleteTarget(purchase)}
                          className="p-2 rounded-lg text-stone-400 hover:bg-red-50 hover:text-red-600 transition-colors"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Add/Edit modal */}
      <Modal open={showModal} onClose={() => { setShowModal(false); resetForm(); }} title={editTarget ? 'Edit purchase' : 'Add purchase'}>
        <div className="space-y-4">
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
            <label className="label">Description</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="input"
              placeholder="Groceries from Walmart"
            />
          </div>

          <div>
            <label className="label">Category</label>
            <select value={category} onChange={(e) => setCategory(e.target.value as PurchaseCategory)} className="input">
              {categories.map((c) => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="label">Who paid</label>
            <select value={payerId} onChange={(e) => setPayerId(e.target.value)} className="input">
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

          <div>
            <label className="label">Date</label>
            <input
              type="date"
              value={purchaseDate}
              onChange={(e) => setPurchaseDate(e.target.value)}
              className="input"
            />
          </div>

          {formError && (
            <div className="text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2 animate-fade-in">
              {formError}
            </div>
          )}

          <button onClick={handleSave} disabled={saving} className="btn-primary w-full">
            {saving ? 'Saving...' : editTarget ? 'Save changes' : 'Add purchase'}
          </button>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && handleDelete(deleteTarget)}
        title="Delete purchase?"
        message="This will remove the purchase record and recalculate balances. This action cannot be undone."
        confirmLabel="Delete"
      />
    </div>
  );
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
