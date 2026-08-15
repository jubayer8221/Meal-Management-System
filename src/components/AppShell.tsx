import { NavLink, useNavigate } from 'react-router-dom';
import type { ReactNode } from 'react';
import { Home, UtensilsCrossed, ShoppingCart, Users, Scale, Settings, LogOut } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useHostel } from '@/context/HostelContext';
import { Avatar } from '@/components/Avatar';
import { getDisplayName } from '@/lib/format';

interface NavItem {
  to: string;
  label: string;
  icon: typeof Home;
  end?: boolean;
}

const navItems: NavItem[] = [
  { to: '/app', label: 'Dashboard', icon: Home, end: true },
  { to: '/app/meals', label: 'Meals', icon: UtensilsCrossed },
  { to: '/app/purchases', label: 'Purchases', icon: ShoppingCart },
  { to: '/app/settlements', label: 'Settle', icon: Scale },
];

const adminNavItems: NavItem[] = [
  { to: '/app/members', label: 'Members', icon: Users },
  { to: '/app/settings', label: 'Settings', icon: Settings },
];

export function AppShell({ children }: { children: ReactNode }) {
  const { user, signOut } = useAuth();
  const { hostel, membership } = useHostel();
  const navigate = useNavigate();

  const isAdmin = membership?.role === 'admin';
  const allNav = isAdmin ? [...navItems, ...adminNavItems] : navItems;

  const handleSignOut = async () => {
    await signOut();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-stone-50 flex flex-col">
      {/* Desktop sidebar */}
      <aside className="hidden md:flex fixed left-0 top-0 bottom-0 w-64 flex-col border-r border-stone-200 bg-white">
        <div className="px-5 py-5 border-b border-stone-100">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-green-500 to-teal-600 flex items-center justify-center">
              <UtensilsCrossed size={20} className="text-white" />
            </div>
            <div>
              <div className="font-bold text-stone-900 text-sm">HostelMess</div>
              <div className="text-xs text-stone-400">{hostel?.name || '...'}</div>
            </div>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {allNav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-green-50 text-green-700'
                    : 'text-stone-600 hover:bg-stone-50 hover:text-stone-900'
                }`
              }
            >
              <item.icon size={18} />
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="px-3 py-4 border-t border-stone-100">
          <div className="flex items-center gap-3 px-3 py-2 mb-2">
            <Avatar name={user?.user_metadata?.full_name ?? null} email={user?.email || ''} size="sm" />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium text-stone-900 truncate">
                {getDisplayName(user?.user_metadata?.full_name ?? null, user?.email || '')}
              </div>
              <div className="text-xs text-stone-400 truncate">{user?.email}</div>
            </div>
          </div>
          <button
            onClick={handleSignOut}
            className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-stone-600 hover:bg-stone-50 hover:text-stone-900 transition-colors w-full"
          >
            <LogOut size={18} />
            Sign out
          </button>
        </div>
      </aside>

      {/* Main content */}
      <div className="md:ml-64 flex flex-col min-h-screen">
        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 pb-24 md:pb-8 max-w-5xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile bottom nav */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-stone-200 px-2 py-1.5 flex justify-around items-center z-40">
        {allNav.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              `nav-item ${isActive ? 'nav-item-active' : ''}`
            }
          >
            <item.icon size={22} />
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
