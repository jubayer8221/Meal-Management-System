import { getInitials } from '@/lib/format';

interface AvatarProps {
  name: string | null;
  email: string;
  size?: 'sm' | 'md' | 'lg';
}

const sizeClasses = {
  sm: 'w-8 h-8 text-xs',
  md: 'w-10 h-10 text-sm',
  lg: 'w-14 h-14 text-lg',
};

export function Avatar({ name, email, size = 'md' }: AvatarProps) {
  const initials = getInitials(name, email);

  return (
    <div
      className={`${sizeClasses[size]} rounded-full bg-gradient-to-br from-green-500 to-teal-600 text-white font-semibold flex items-center justify-center shrink-0`}
    >
      {initials}
    </div>
  );
}
