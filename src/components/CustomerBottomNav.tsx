import { Home, Package, ShoppingBag, Tag, User } from 'lucide-react';
import type { AppView } from '../types';

interface CustomerBottomNavProps {
  currentView: AppView;
  cartCount: number;
  onHome: () => void;
  onOffers: () => void;
  onOrders: () => void;
  onOpenCart: () => void;
  onOpenAccount: () => void;
}

export function CustomerBottomNav({
  currentView,
  cartCount,
  onHome,
  onOffers,
  onOrders,
  onOpenCart,
  onOpenAccount,
}: CustomerBottomNavProps) {
  return (
    <nav
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-[#E0E7E2] h-14 grid grid-cols-5 items-center"
      aria-label="Mobile storefront navigation"
    >
      <button
        type="button"
        onClick={onHome}
        className={`flex flex-col items-center justify-center gap-0.5 h-full text-[11px] font-medium cursor-pointer ${
          currentView === 'shop' || currentView === 'product' ? 'text-[#156B3F]' : 'text-[#52645B]'
        }`}
      >
        <Home className="w-4 h-4" />
        <span>Shop</span>
      </button>
      <button
        type="button"
        onClick={onOffers}
        className="flex flex-col items-center justify-center gap-0.5 h-full text-[11px] font-medium text-[#52645B] cursor-pointer"
      >
        <Tag className="w-4 h-4" />
        <span>Offers</span>
      </button>
      <button
        type="button"
        onClick={onOrders}
        className={`flex flex-col items-center justify-center gap-0.5 h-full text-[11px] font-medium cursor-pointer ${
          currentView === 'orders' ? 'text-[#156B3F]' : 'text-[#52645B]'
        }`}
      >
        <Package className="w-4 h-4" />
        <span>Orders</span>
      </button>
      <button
        type="button"
        onClick={onOpenCart}
        className="relative flex flex-col items-center justify-center gap-0.5 h-full text-[11px] font-medium text-[#52645B] cursor-pointer"
      >
        <div className="relative">
          <ShoppingBag className="w-4 h-4" />
          {cartCount > 0 && (
            <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#EAB308] text-[#1A1A0A] font-mono text-[10px] font-bold flex items-center justify-center tabular-nums">
              {cartCount}
            </span>
          )}
        </div>
        <span>Cart</span>
      </button>
      <button
        type="button"
        onClick={onOpenAccount}
        className="flex flex-col items-center justify-center gap-0.5 h-full text-[11px] font-medium text-[#52645B] cursor-pointer"
      >
        <User className="w-4 h-4" />
        <span>Account</span>
      </button>
    </nav>
  );
}
