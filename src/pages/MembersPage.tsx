import { useEffect, useState, useCallback } from 'react';
import { Users, Plus, KeyRound, Copy, UserMinus, Shield } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useHostel } from '@/context/HostelContext';
import { supabase } from '@/lib/supabase';
import { PageHeader, EmptyState, ConfirmDialog } from '@/components/ui';
import { Avatar } from '@/components/Avatar';
import { RoleChip } from '@/components/StatusChip';
import { formatDate, getDisplayName } from '@/lib/format';
import { Modal } from '@/components/Modal';
import type { Profile, Membership, InviteCode } from '@/lib/types';

export function MembersPage() {
  const { user } = useAuth();
  const { hostel, membership, memberships, refresh } = useHostel();
  const [memberProfiles, setMemberProfiles] = useState<Map<string, Profile>>(new Map());
  const [loading, setLoading] = useState(true);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteCodes, setInviteCodes] = useState<InviteCode[]>([]);
  const [newCode, setNewCode] = useState('');
  const [removeTarget, setRemoveTarget] = useState<Membership | null>(null);
  const [editRoleTarget, setEditRoleTarget] = useState<Membership | null>(null);

  const loadProfiles = useCallback(async () => {
    if (!memberships.length) return;
    const userIds = memberships.map((m) => m.user_id);
    const { data } = await supabase
      .from('profiles')
      .select('id, email, full_name')
      .in('id', userIds);
    const map = new Map<string, Profile>();
    for (const p of (data as Profile[]) || []) map.set(p.id, p);
    setMemberProfiles(map);
    setLoading(false);
  }, [memberships]);

  const loadInviteCodes = useCallback(async () => {
    if (!hostel) return;
    const { data } = await supabase
      .from('invite_codes')
      .select('*')
      .eq('hostel_id', hostel.id)
      .order('created_at', { ascending: false });
    setInviteCodes((data as InviteCode[]) || []);
  }, [hostel]);

  useEffect(() => {
    loadProfiles();
    loadInviteCodes();
  }, [loadProfiles, loadInviteCodes]);

  const generateInviteCode = async () => {
    if (!hostel || !user) return;
    const code = Math.random().toString(36).substring(2, 8).toUpperCase() + Math.random().toString(36).substring(2, 6).toUpperCase();
    const { data, error } = await supabase
      .from('invite_codes')
      .insert({
        hostel_id: hostel.id,
        code,
        max_uses: 5,
        expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      })
      .select()
      .single();

    if (!error && data) {
      setNewCode(code);
      await loadInviteCodes();
    }
  };

  const handleRemoveMember = async (m: Membership) => {
    // Deactivate instead of delete (preserves historical data)
    const { error } = await supabase
      .from('memberships')
      .update({ is_active: false, leave_date: new Date().toISOString().slice(0, 10) })
      .eq('id', m.id);
    if (!error) {
      await refresh();
      await loadProfiles();
    }
  };

  const handleToggleRole = async (m: Membership) => {
    const newRole = m.role === 'admin' ? 'member' : 'admin';
    const { error } = await supabase
      .from('memberships')
      .update({ role: newRole })
      .eq('id', m.id);
    if (!error) {
      await refresh();
      setEditRoleTarget(null);
    }
  };

  const handleDeleteInvite = async (code: InviteCode) => {
    const { error } = await supabase.from('invite_codes').delete().eq('id', code.id);
    if (!error) await loadInviteCodes();
  };

  if (loading) {
    return <div className="text-stone-400 text-sm py-20 text-center">Loading members...</div>;
  }

  if (!hostel) return null;
  const isAdmin = membership?.role === 'admin';

  if (!isAdmin) {
    return (
      <div className="animate-fade-in">
        <PageHeader title="Members" subtitle="View your hostel members" />
        <div className="card overflow-hidden">
          <div className="divide-y divide-stone-100">
            {memberships.map((m) => {
              const profile = memberProfiles.get(m.user_id);
              const isMe = m.user_id === user?.id;
              return (
                <div key={m.id} className="flex items-center justify-between px-5 py-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar name={profile?.full_name ?? null} email={profile?.email ?? ''} size="sm" />
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-stone-900 truncate">
                        {getDisplayName(profile?.full_name ?? null, profile?.email ?? '')}
                        {isMe && <span className="text-green-600 ml-1.5">(you)</span>}
                      </div>
                      <div className="text-xs text-stone-400">Joined {formatDate(m.join_date)}</div>
                    </div>
                  </div>
                  <RoleChip role={m.role} />
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="animate-fade-in">
      <PageHeader
        title="Members"
        subtitle="Manage members and invite codes"
        action={
          <button onClick={() => { setShowInviteModal(true); generateInviteCode(); }} className="btn-primary">
            <KeyRound size={18} /> Invite
          </button>
        }
      />

      <div className="card overflow-hidden mb-6">
        <div className="px-5 py-4 border-b border-stone-100">
          <div className="flex items-center gap-2">
            <Users size={18} className="text-stone-400" />
            <h2 className="font-semibold text-stone-900">Active members ({memberships.length})</h2>
          </div>
        </div>
        <div className="divide-y divide-stone-100">
          {memberships.map((m) => {
            const profile = memberProfiles.get(m.user_id);
            const isMe = m.user_id === user?.id;
            return (
              <div key={m.id} className="flex items-center justify-between px-5 py-3">
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar name={profile?.full_name ?? null} email={profile?.email ?? ''} size="sm" />
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-stone-900 truncate">
                      {getDisplayName(profile?.full_name ?? null, profile?.email ?? '')}
                      {isMe && <span className="text-green-600 ml-1.5">(you)</span>}
                    </div>
                    <div className="text-xs text-stone-400 truncate">{profile?.email}</div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <RoleChip role={m.role} />
                  {!isMe && (
                    <div className="flex gap-1">
                      <button
                        onClick={() => setEditRoleTarget(m)}
                        className="p-2 rounded-lg text-stone-400 hover:bg-stone-100 hover:text-stone-600 transition-colors"
                        title={m.role === 'admin' ? 'Make member' : 'Make admin'}
                      >
                        <Shield size={16} />
                      </button>
                      <button
                        onClick={() => setRemoveTarget(m)}
                        className="p-2 rounded-lg text-stone-400 hover:bg-red-50 hover:text-red-600 transition-colors"
                        title="Deactivate member"
                      >
                        <UserMinus size={16} />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Invite codes */}
      {inviteCodes.length > 0 && (
        <div className="card overflow-hidden">
          <div className="px-5 py-4 border-b border-stone-100">
            <div className="flex items-center gap-2">
              <KeyRound size={18} className="text-stone-400" />
              <h2 className="font-semibold text-stone-900">Active invite codes</h2>
            </div>
          </div>
          <div className="divide-y divide-stone-100">
            {inviteCodes.map((code) => (
              <div key={code.id} className="flex items-center justify-between px-5 py-3">
                <div>
                  <div className="text-sm font-mono font-semibold text-stone-900 tracking-widest">{code.code}</div>
                  <div className="text-xs text-stone-400">
                    {code.uses}/{code.max_uses === 0 ? '∞' : code.max_uses} used
                    {code.expires_at && ` · expires ${formatDate(code.expires_at.slice(0, 10))}`}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => navigator.clipboard.writeText(code.code)}
                    className="btn-ghost"
                  >
                    <Copy size={16} /> Copy
                  </button>
                  <button
                    onClick={() => handleDeleteInvite(code)}
                    className="p-2 rounded-lg text-stone-400 hover:bg-red-50 hover:text-red-600 transition-colors"
                  >
                    <UserMinus size={16} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Invite modal */}
      <Modal open={showInviteModal} onClose={() => setShowInviteModal(false)} title="Invite members">
        <div className="space-y-4">
          {newCode && (
            <div className="bg-green-50 border border-green-200 rounded-xl p-4 text-center">
              <div className="text-xs text-green-600 font-medium mb-1">Share this code</div>
              <div className="text-2xl font-mono font-bold text-green-700 tracking-widest">{newCode}</div>
              <div className="text-xs text-stone-400 mt-2">Valid for 7 days, up to 5 uses</div>
              <button
                onClick={() => navigator.clipboard.writeText(newCode)}
                className="btn-secondary mt-3"
              >
                <Copy size={16} /> Copy code
              </button>
            </div>
          )}

          <button onClick={generateInviteCode} className="btn-secondary w-full">
            <Plus size={18} /> Generate another code
          </button>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!removeTarget}
        onClose={() => setRemoveTarget(null)}
        onConfirm={() => removeTarget && handleRemoveMember(removeTarget)}
        title="Deactivate member?"
        message="This member will no longer be able to access the hostel. Their historical meals and purchases are preserved."
        confirmLabel="Deactivate"
      />

      <ConfirmDialog
        open={!!editRoleTarget}
        onClose={() => setEditRoleTarget(null)}
        onConfirm={() => editRoleTarget && handleToggleRole(editRoleTarget)}
        title={editRoleTarget?.role === 'admin' ? 'Remove admin?' : 'Make admin?'}
        message={editRoleTarget?.role === 'admin' ? 'This member will become a regular member.' : 'This member will gain admin privileges.'}
        confirmLabel={editRoleTarget?.role === 'admin' ? 'Make member' : 'Make admin'}
        danger={editRoleTarget?.role === 'admin'}
      />
    </div>
  );
}
