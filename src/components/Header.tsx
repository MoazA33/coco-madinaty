import { ShoppingBag } from 'lucide-react';

interface HeaderProps {
  cartCount: number;
  onOpenCart: () => void;
}

export function Header({ cartCount, onOpenCart }: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-[#E5E3DC] bg-[#FAFAF8]/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-4 py-3.5 sm:px-6">
        <a
          href="#top"
          className="font-display text-xl font-semibold tracking-tight text-[#161614] whitespace-nowrap shrink-0"
        >
          The Way Cafe & Restaurant
        </a>

        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-[#52514B]"
        >
          <a
            href="#highlights"
            className="transition-colors hover:text-[#161614] whitespace-nowrap shrink-0"
          >
            Highlights
          </a>
          <a
            href="#menu"
            className="transition-colors hover:text-[#161614] whitespace-nowrap shrink-0"
          >
            Menu
          </a>
          <a
            href="#reviews"
            className="transition-colors hover:text-[#161614] whitespace-nowrap shrink-0"
          >
            Reviews
          </a>
          <a
            href="#visit"
            className="transition-colors hover:text-[#161614] whitespace-nowrap shrink-0"
          >
            Visit
          </a>
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onOpenCart}
            aria-label={`Open order bag, ${cartCount} items`}
            className="inline-flex items-center gap-2 rounded-lg bg-[#1F4E3D] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#173B2E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F4E3D] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShoppingBag className="h-4 w-4" aria-hidden="true" />
            <span>Order Bag</span>
            <span className="tabular-nums font-semibold">({cartCount})</span>
          </button>
        </div>
      </div>
    </header>
  );
}
