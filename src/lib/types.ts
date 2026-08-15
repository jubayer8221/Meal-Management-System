export type Role = 'admin' | 'member';
export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack';
export type GuestMealRule = 'host' | 'split';
export type PurchaseCategory = 'groceries' | 'utilities' | 'supplies' | 'other';
export type PurchaseStatus = 'pending' | 'approved' | 'rejected';
export type SettlementStatus = 'pending' | 'paid';

export interface Hostel {
  id: string;
  name: string;
  address: string | null;
  currency: string;
  cycle_start_day: number;
  timezone: string;
  guest_meal_rule: GuestMealRule;
  max_meals_per_type: number;
  created_by: string;
  created_at: string;
}

export interface Membership {
  id: string;
  hostel_id: string;
  user_id: string;
  role: Role;
  join_date: string;
  leave_date: string | null;
  is_active: boolean;
  created_at: string;
}

export interface MealLog {
  id: string;
  hostel_id: string;
  user_id: string;
  meal_date: string;
  meal_type: MealType;
  count: number;
  is_guest: boolean;
  logged_by: string;
  note: string | null;
  created_at: string;
}

export interface Purchase {
  id: string;
  hostel_id: string;
  payer_id: string;
  purchase_date: string;
  amount: number;
  description: string;
  category: PurchaseCategory;
  status: PurchaseStatus;
  logged_by: string;
  created_at: string;
}

export interface Settlement {
  id: string;
  hostel_id: string;
  from_user_id: string;
  to_user_id: string;
  amount: number;
  settlement_date: string;
  note: string | null;
  status: SettlementStatus;
  created_by: string;
  created_at: string;
}

export interface InviteCode {
  id: string;
  hostel_id: string;
  code: string;
  max_uses: number;
  uses: number;
  expires_at: string | null;
  created_by: string;
  created_at: string;
}

export interface Profile {
  id: string;
  email: string;
  full_name: string | null;
}

export interface MemberWithProfile extends Membership {
  profile: Profile | null;
}

export interface MealLogWithProfile extends MealLog {
  profile: Profile | null;
}

export interface PurchaseWithProfile extends Purchase {
  payer_profile: Profile | null;
}

export interface SettlementWithProfiles extends Settlement {
  from_profile: Profile | null;
  to_profile: Profile | null;
}
