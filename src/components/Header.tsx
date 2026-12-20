import { Menu, ShoppingBag, X } from 'lucide-react';
import { useState } from 'react';
import type { AppView } from '../types';

interface HeaderProps {
  currentView: AppView;
  onNavigate: (view: AppView) => void;
  cartCount: number;
  onOpenCart: () => void;
  isStaff: boolean;
  onScrollToSection: (sectionId: string) => void;
}

export function Header({
  currentView,
  onNavigate,
  cartCount,
  onOpenCart,
  isStaff,
  onScrollToSection,
}: HeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleLink = (view: AppView, sectionId?: string) => {
    setMobileMenuOpen(false);
    if (sectionId) {
      if (currentView !== 'shop') {
        onNavigate('shop');
        window.setTimeout(() => onScrollToSection(sectionId), 80);
      } else {
        onScrollToSection(sectionId);
      }
      return;
    }
    onNavigate(view);
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-[#E0E7E2]">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line brand wordmark */}
        <button
          type="button"
          onClick={() => handleLink('shop')}
          className="font-display text-xl font-bold tracking-tight text-[#156B3F] whitespace-nowrap shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#156B3F] rounded"
        >
          MasalaMart
        </button>

        {/* Zone 2: Customer-only concise single-line navigation links */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#52645B]" aria-label="Store navigation">
          <button
            type="button"
            onClick={() => handleLink('shop')}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
              currentView === 'shop' || currentView === 'product'
                ? 'border-[#156B3F] text-[#11221A]'
                : 'border-transparent hover:text-[#11221A]'
            }`}
          >
            Shop
          </button>
          <button
            type="button"
            onClick={() => handleLink('shop', 'offers-section')}
            className="whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent hover:text-[#11221A] transition-colors cursor-pointer"
          >
            Offers
          </button>
          <button
            type="button"
            onClick={() => handleLink('orders')}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
              currentView === 'orders'
                ? 'border-[#156B3F] text-[#11221A]'
                : 'border-transparent hover:text-[#11221A]'
            }`}
          >
            My Orders
          </button>
          {isStaff && (
            <button
              type="button"
              onClick={() => handleLink('delivery')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                currentView === 'delivery'
                  ? 'border-[#156B3F] text-[#11221A]'
                  : 'border-transparent hover:text-[#11221A]'
              }`}
            >
              Deliveries
            </button>
          )}
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenCart}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-[#156B3F] text-white hover:bg-[#0F5230] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#156B3F] focus-visible:ring-offset-2"
            aria-label={`Open shopping cart with ${cartCount} items`}
          >
            <ShoppingBag className="w-4 h-4" />
            <span>Cart</span>
            {cartCount > 0 && (
              <span className="tabular-nums font-mono text-xs bg-[#EAB308] text-[#1A1A0A] px-1.5 py-0.5 rounded font-semibold leading-none">
                {cartCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="md:hidden p-2 rounded-lg text-[#11221A] hover:bg-[#F1F5F2] transition-colors cursor-pointer"
            aria-label="Toggle navigation menu"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <div className="md:hidden border-t border-[#E0E7E2] bg-white px-4 py-3 flex flex-col gap-1 animate-mm-fade-in">
          <button
            type="button"
            onClick={() => handleLink('shop')}
            className="text-left px-3 py-2.5 rounded-lg text-sm font-medium text-[#11221A] hover:bg-[#F1F5F2]"
          >
            Shop
          </button>
          <button
            type="button"
            onClick={() => handleLink('shop', 'offers-section')}
            className="text-left px-3 py-2.5 rounded-lg text-sm font-medium text-[#11221A] hover:bg-[#F1F5F2]"
          >
            Offers
          </button>
          <button
            type="button"
            onClick={() => handleLink('orders')}
            className="text-left px-3 py-2.5 rounded-lg text-sm font-medium text-[#11221A] hover:bg-[#F1F5F2]"
          >
            My Orders
          </button>
          {isStaff && (
            <button
              type="button"
              onClick={() => handleLink('delivery')}
              className="text-left px-3 py-2.5 rounded-lg text-sm font-medium text-[#11221A] hover:bg-[#F1F5F2]"
            >
              Deliveries
            </button>
          )}
        </div>
      )}
    </header>
  );
}
