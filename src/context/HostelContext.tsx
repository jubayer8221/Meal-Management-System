import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Membership, Hostel } from '@/lib/types';
import { supabase } from '@/lib/supabase';

interface HostelContextValue {
  hostel: Hostel | null;
  membership: Membership | null;
  memberships: Membership[];
  loading: boolean;
  refresh: () => Promise<void>;
}

const HostelContext = createContext<HostelContextValue | undefined>(undefined);

export function HostelProvider({ children }: { children: ReactNode }) {
  const [hostel, setHostel] = useState<Hostel | null>(null);
  const [membership, setMembership] = useState<Membership | null>(null);
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      setHostel(null);
      setMembership(null);
      setMemberships([]);
      setLoading(false);
      return;
    }

    // Get the user's active membership
    const { data: myMemberships } = await supabase
      .from('memberships')
      .select('*')
      .eq('user_id', user.id)
      .eq('is_active', true);

    if (!myMemberships || myMemberships.length === 0) {
      setHostel(null);
      setMembership(null);
      setMemberships([]);
      setLoading(false);
      return;
    }

    const currentMembership = myMemberships[0];
    setMembership(currentMembership);

    // Get the hostel
    const { data: hostelData } = await supabase
      .from('hostels')
      .select('*')
      .eq('id', currentMembership.hostel_id)
      .maybeSingle();

    setHostel(hostelData as Hostel | null);

    // Get all memberships for this hostel
    const { data: allMemberships } = await supabase
      .from('memberships')
      .select('*')
      .eq('hostel_id', currentMembership.hostel_id)
      .eq('is_active', true);

    setMemberships((allMemberships as Membership[]) || []);
    setLoading(false);
  };

  useEffect(() => {
    const { data: authListener } = supabase.auth.onAuthStateChange(() => {
      (async () => {
        await refresh();
      })();
    });

    // Also load on mount
    refresh();

    return () => {
      authListener.subscription.unsubscribe();
    };
  }, []);

  return (
    <HostelContext.Provider value={{ hostel, membership, memberships, loading, refresh }}>
      {children}
    </HostelContext.Provider>
  );
}

export function useHostel() {
  const ctx = useContext(HostelContext);
  if (!ctx) throw new Error('useHostel must be used within HostelProvider');
  return ctx;
}
