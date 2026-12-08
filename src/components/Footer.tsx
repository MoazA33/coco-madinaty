import { Lock, ShieldCheck } from 'lucide-react';

interface FooterProps {
  isAdmin: boolean;
  onAdminClick: () => void;
}

export function Footer({ isAdmin, onAdminClick }: FooterProps) {
  return (
    <footer className="border-t border-[#E5E3DC] bg-[#FAFAF8]">
      <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-4 py-10 sm:flex-row sm:items-center sm:px-6">
        <div>
          <p className="font-display text-lg font-semibold text-[#161614]">
            The Way Cafe & Restaurant
          </p>
          <p className="mt-1 text-xs text-[#52514B]">
            Fifth Settlement, New Cairo · Open Daily · Closes 2:00 AM · Outdoor seating & Free parking · Dine-in, Takeaway & Delivery{' '}
            <a href="tel:01067450022" className="hover:underline tabular-nums">
              010 67450022
            </a>{' '}
            ·{' '}
            <span className="inline-flex items-center gap-1 font-medium text-[#1F4E3D]">
              <Lock className="h-3 w-3" aria-hidden="true" />
              Encrypted Checkout
            </span>
          </p>
        </div>

        <div className="flex items-center gap-4">
          <a
            href="#menu"
            className="text-xs font-medium text-[#52514B] hover:text-[#161614]"
          >
            Menu
          </a>
          <a
            href="#visit"
            className="text-xs font-medium text-[#52514B] hover:text-[#161614]"
          >
            Directions
          </a>

          <button
            type="button"
            onClick={onAdminClick}
            aria-label={isAdmin ? 'Open Admin Panel' : 'Admin Login'}
            data-testid="admin-trigger-btn"
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isAdmin
                ? 'border-[#1F4E3D] bg-[#1F4E3D] text-white hover:bg-[#173B2E]'
                : 'border-[#D4D1C7] bg-white text-[#52514B] hover:border-[#161614] hover:text-[#161614]'
            }`}
          >
            {isAdmin ? (
              <>
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Admin Panel</span>
              </>
            ) : (
              <>
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Admin</span>
              </>
            )}
          </button>
        </div>
      </div>
    </footer>
  );
}
