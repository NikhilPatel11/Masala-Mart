import {
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Package,
  ShieldAlert,
  ShieldCheck,
  Store,
  Truck,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import type { Coupon, Product, StoreSettings } from '../types';
import { AdminDashboardView, type AdminTab } from './AdminDashboardView';
import { DeliveryView } from './DeliveryView';
import { PWAInstallButton } from './PWAInstallButton';

interface AdminAppShellProps {
  authReady: boolean;
  user: { uid: string; displayName: string | null; email: string | null } | null;
  isAdmin: boolean;
  products: Product[];
  coupons: Coupon[];
  storeSettings: StoreSettings;
  onRefreshCatalog: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onOpenStorefront: () => void;
}

export function AdminAppShell({
  authReady,
  user,
  isAdmin,
  products,
  coupons,
  storeSettings,
  onRefreshCatalog,
  onSignIn,
  onSignOut,
  onOpenStorefront,
}: AdminAppShellProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('orders');
  const [mode, setMode] = useState<'admin' | 'delivery'>('admin');

  // Top Header shared across locked & unlocked states for standalone Owner App feel
  const AdminBrandBar = (
    <header className="sticky top-0 z-40 bg-[#0F301E] text-white border-b border-white/10">
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="w-8 h-8 rounded-lg bg-[#EAB308] text-[#0F301E] font-display font-bold text-sm flex items-center justify-center">
            M
          </div>
          <div className="leading-tight">
            <span className="font-display font-bold text-base tracking-tight whitespace-nowrap block">
              MasalaMart Owner
            </span>
            <span className="text-[10px] text-[#FEF08A]/90 whitespace-nowrap block">
              Nikhil Patel · Jayesh Patel
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <PWAInstallButton
            appName="MasalaMart Owner App"
            label="Install Admin App"
            variant="admin"
          />
          <button
            type="button"
            onClick={onOpenStorefront}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-white/25 text-white/90 hover:bg-white/10 whitespace-nowrap cursor-pointer"
          >
            <Store className="w-3.5 h-3.5" />
            Customer Store
          </button>
          {user && (
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg text-white/80 hover:text-white hover:bg-white/10 cursor-pointer"
              aria-label="Sign out of owner app"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );

  // Loading auth state
  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F4F7F5] flex flex-col">
        {AdminBrandBar}
        <div className="flex-1 flex items-center justify-center p-6 text-sm text-[#52645B]">
          Verifying owner credentials...
        </div>
      </div>
    );
  }

  // Not signed in -> Dedicated Owner Sign-In screen
  if (!user) {
    return (
      <div className="min-h-screen bg-[#F4F7F5] flex flex-col">
        {AdminBrandBar}
        <main className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#E0E7E2] rounded-2xl p-8 text-center space-y-5 shadow-sm">
            <div className="w-14 h-14 rounded-2xl bg-[#0F301E] text-[#EAB308] mx-auto flex items-center justify-center">
              <ShieldCheck className="w-7 h-7" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-bold text-[#11221A]">
                Owner &amp; Admin Access Only
              </h1>
              <p className="text-sm text-[#52645B] mt-2 leading-relaxed">
                Dedicated operations app for MasalaMart admins (<strong>Nikhil Patel &amp; Jayesh Patel</strong>) to add products, view customer orders, and manage deliveries.
              </p>
            </div>
            <div className="space-y-2.5 pt-2">
              <button
                type="button"
                onClick={onSignIn}
                className="w-full py-3 rounded-xl bg-[#0F301E] text-white text-sm font-semibold hover:bg-[#156B3F] transition-colors cursor-pointer"
              >
                Sign In with Google
              </button>
              <button
                type="button"
                onClick={onOpenStorefront}
                className="w-full py-2.5 rounded-xl border border-[#E0E7E2] text-[#52645B] text-xs font-semibold hover:text-[#11221A] hover:bg-[#F8FAF8] cursor-pointer"
              >
                Return to Customer Storefront
              </button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  // Signed in as non-admin customer -> Strictly Blocked
  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-[#F4F7F5] flex flex-col">
        {AdminBrandBar}
        <main className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#FECDCA] rounded-2xl p-8 text-center space-y-5 shadow-sm">
            <div className="w-14 h-14 rounded-2xl bg-[#FEF3F2] text-[#B42318] mx-auto flex items-center justify-center">
              <ShieldAlert className="w-7 h-7" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-bold text-[#11221A]">Access Denied</h1>
              <p className="text-sm text-[#52645B] mt-2 leading-relaxed">
                The account <strong className="text-[#11221A]">{user.email}</strong> does not have owner or administrator permissions for MasalaMart.
              </p>
            </div>
            <div className="space-y-2.5 pt-2">
              <button
                type="button"
                onClick={onSignOut}
                className="w-full py-2.5 rounded-xl bg-[#0F301E] text-white text-sm font-semibold hover:bg-[#156B3F] cursor-pointer"
              >
                Switch Account
              </button>
              <button
                type="button"
                onClick={onOpenStorefront}
                className="w-full py-2.5 rounded-xl border border-[#E0E7E2] text-[#11221A] text-xs font-semibold hover:bg-[#F8FAF8] cursor-pointer"
              >
                Go to Customer Storefront
              </button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  // Authorized Owner / Admin Operations App
  return (
    <div className="min-h-screen bg-[#F4F7F5] flex flex-col pb-16 md:pb-0">
      {AdminBrandBar}

      {/* Desktop sub-toolbar switching Admin vs Self-Delivery */}
      <div className="hidden md:block bg-white border-b border-[#E0E7E2]">
        <div className="max-w-[1360px] mx-auto px-6 h-11 flex items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setMode('admin')}
              className={`px-3 py-1.5 rounded-md font-semibold cursor-pointer ${
                mode === 'admin' ? 'bg-[#E8F4ED] text-[#156B3F]' : 'text-[#52645B] hover:text-[#11221A]'
              }`}
            >
              Admin Operations
            </button>
            <button
              type="button"
              onClick={() => setMode('delivery')}
              className={`px-3 py-1.5 rounded-md font-semibold cursor-pointer ${
                mode === 'delivery' ? 'bg-[#E8F4ED] text-[#156B3F]' : 'text-[#52645B] hover:text-[#11221A]'
              }`}
            >
              Owner Self-Delivery Mode
            </button>
          </div>
          <span className="text-[#52645B]">
            Signed in as <strong className="text-[#11221A]">{user.email}</strong>
          </span>
        </div>
      </div>

      <main className="flex-1">
        {mode === 'admin' ? (
          <AdminDashboardView
            user={user}
            products={products}
            coupons={coupons}
            storeSettings={storeSettings}
            onRefreshCatalog={onRefreshCatalog}
            controlledTab={activeTab}
            onTabChange={(next) => setActiveTab(next)}
          />
        ) : (
          <DeliveryView user={user} isAdmin={isAdmin} storeSettings={storeSettings} />
        )}
      </main>

      {/* Mobile Native-App-Style Bottom Bar for Admin Operations */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#0F301E] text-white border-t border-white/10 h-14 grid grid-cols-5 items-center"
        aria-label="Owner app mobile navigation"
      >
        <button
          type="button"
          onClick={() => {
            setMode('admin');
            setActiveTab('overview');
          }}
          className={`flex flex-col items-center justify-center gap-0.5 h-full text-[11px] font-medium cursor-pointer ${
            mode === 'admin' && activeTab === 'overview' ? 'text-[#EAB308]' : 'text-white/75'
          }`}
        >
          <LayoutDashboard className="w-4 h-4" />
          <span>Overview</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('admin');
            setActiveTab('orders');
          }}
          className={`flex flex-col items-center justify-center gap-0.5 h-full text-[11px] font-medium cursor-pointer ${
            mode === 'admin' && activeTab === 'orders' ? 'text-[#EAB308]' : 'text-white/75'
          }`}
        >
          <ClipboardList className="w-4 h-4" />
          <span>Orders</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('admin');
            setActiveTab('customers');
          }}
          className={`flex flex-col items-center justify-center gap-0.5 h-full text-[11px] font-medium cursor-pointer ${
            mode === 'admin' && activeTab === 'customers' ? 'text-[#EAB308]' : 'text-white/75'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>Customers</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('admin');
            setActiveTab('products');
          }}
          className={`flex flex-col items-center justify-center gap-0.5 h-full text-[11px] font-medium cursor-pointer ${
            mode === 'admin' && activeTab === 'products' ? 'text-[#EAB308]' : 'text-white/75'
          }`}
        >
          <Package className="w-4 h-4" />
          <span>Products</span>
        </button>
        <button
          type="button"
          onClick={() => setMode('delivery')}
          className={`flex flex-col items-center justify-center gap-0.5 h-full text-[11px] font-medium cursor-pointer ${
            mode === 'delivery' ? 'text-[#EAB308]' : 'text-white/75'
          }`}
        >
          <Truck className="w-4 h-4" />
          <span>Deliver</span>
        </button>
      </nav>
    </div>
  );
}
