import { APIProvider } from '@vis.gl/react-google-maps';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { collection, doc, getDoc, getDocs, limit, orderBy, query } from 'firebase/firestore';
import { ArrowRight, Bell, Check, Copy, MapPin, Search, ShieldCheck, Truck, User as UserIcon, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AccountModal } from './components/AccountModal';
import { AdminAppShell } from './components/AdminAppShell';
import { CartDrawer } from './components/CartDrawer';
import { CheckoutView } from './components/CheckoutView';
import { CustomerBottomNav } from './components/CustomerBottomNav';
import { DeliveryView } from './components/DeliveryView';
import { Header } from './components/Header';
import { LocationPickerMap } from './components/LocationPickerMap';
import { OrdersView } from './components/OrdersView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { ProductCard } from './components/ProductCard';
import { ProductDetailView } from './components/ProductDetailView';
import { DEFAULT_STORE_SETTINGS, HERO_BANNER_IMAGE, SEED_COUPONS, SEED_PRODUCTS } from './data/seedCatalog';
import { auth, db, googleAuthProvider, isOfflineFirestoreError } from './lib/firebase';
import { checkDeliveryZone, DELIVERY_RADIUS_KM, formatINR, KHOKHRA_CENTER } from './lib/format';
import {
  ADMIN_EMAIL,
  type AppView,
  type CartItem,
  type Coupon,
  type Product,
  type ProductCategory,
  type StoreSettings,
  type UserProfile,
  type WeightOption,
} from './types';

const CART_STORAGE_KEY = 'masalamart_cart_v1';
const MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';

type CollectionFilter = 'all' | 'bestsellers' | 'featured' | 'offers' | 'recent';

function isPathAdmin(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.pathname === '/admin' || window.location.pathname.startsWith('/admin/');
}

function AppShell() {
  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(() => isPathAdmin());
  const [view, setView] = useState<AppView>('shop');
  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isStaff, setIsStaff] = useState(false);

  const [products, setProducts] = useState<Product[]>(SEED_PRODUCTS);
  const [coupons, setCoupons] = useState<Coupon[]>(SEED_COUPONS);
  const [storeSettings, setStoreSettings] = useState<StoreSettings>(DEFAULT_STORE_SETTINGS);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | ProductCategory>('All');
  const [collectionFilter, setCollectionFilter] = useState<CollectionFilter>('all');

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const raw = localStorage.getItem(CART_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as CartItem[]) : [];
    } catch {
      return [];
    }
  });
  const [cartOpen, setCartOpen] = useState(false);
  const [appliedCoupon, setAppliedCoupon] = useState<Coupon | null>(null);
  const [accountOpen, setAccountOpen] = useState(false);
  const [locationModalOpen, setLocationModalOpen] = useState(false);
  const [selectedCityLabel, setSelectedCityLabel] = useState(`Khokhra · Within ${DELIVERY_RADIUS_KM} km`);
  const [deliveryPin, setDeliveryPin] = useState({
    lat: KHOKHRA_CENTER.lat,
    lng: KHOKHRA_CENTER.lng,
  });

  const [toast, setToast] = useState('');
  const [copiedCode, setCopiedCode] = useState('');
  const [quotaExceeded, setQuotaExceeded] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 2600);
  }, []);

  const navigateRoute = useCallback((path: '/' | '/admin') => {
    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }
    setIsAdminRoute(path === '/admin');
    if (path === '/') {
      setView('shop');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Keep route synced with browser back/forward buttons
  useEffect(() => {
    const onPopState = () => {
      setIsAdminRoute(isPathAdmin());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Swap PWA manifest, title, theme color, and icons dynamically between Customer App (/) and Owner App (/admin)
  useEffect(() => {
    const manifestHref = isAdminRoute ? '/admin-manifest.webmanifest' : '/manifest.webmanifest';
    const themeColor = isAdminRoute ? '#0F301E' : '#156B3F';
    const appleTitle = isAdminRoute ? 'MM Owner' : 'MasalaMart';
    const appleIcon = isAdminRoute ? '/admin-apple-touch-icon.png' : '/apple-touch-icon.png';
    const favicon = isAdminRoute ? '/admin-icon.svg' : '/icon.svg';
    const title = isAdminRoute
      ? 'MasalaMart Owner App — Orders & Operations'
      : 'MasalaMart — Fresh Indian Spices & Masala Delivery';

    document.title = title;

    let manifestLink = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    if (!manifestLink) {
      manifestLink = document.createElement('link');
      manifestLink.rel = 'manifest';
      document.head.appendChild(manifestLink);
    }
    manifestLink.href = manifestHref;

    let themeMeta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (!themeMeta) {
      themeMeta = document.createElement('meta');
      themeMeta.name = 'theme-color';
      document.head.appendChild(themeMeta);
    }
    themeMeta.content = themeColor;

    const appleTitleMeta = document.querySelector<HTMLMetaElement>('meta[name="apple-mobile-web-app-title"]');
    if (appleTitleMeta) appleTitleMeta.content = appleTitle;

    const appleIconLink = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]');
    if (appleIconLink) appleIconLink.href = appleIcon;

    const iconLink = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (iconLink) iconLink.href = favicon;
  }, [isAdminRoute]);

  // Listen for Case A Google Maps quota exceeded event
  useEffect(() => {
    const handler = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handler);
    return () => window.removeEventListener('gmp-quota-exceeded', handler);
  }, []);

  // Persist shopping cart locally
  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Ignore storage quota errors
    }
  }, [cart]);

  // Load live catalog from Firestore merged with full default catalog (so all masalas always show alongside custom admin products)
  const loadCatalog = useCallback(async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return;
    }
    try {
      const [productsSnap, couponsSnap, settingsSnap] = await Promise.all([
        getDocs(query(collection(db, 'products'), orderBy('name'), limit(150))),
        getDocs(query(collection(db, 'coupons'), limit(40))),
        getDoc(doc(db, 'settings', 'store')),
      ]);

      const mergedProducts = new Map<string, Product>();
      for (const p of SEED_PRODUCTS) {
        mergedProducts.set(p.id, p);
      }
      if (!productsSnap.empty) {
        for (const d of productsSnap.docs) {
          const item = { id: d.id, ...(d.data() as Omit<Product, 'id'>) };
          mergedProducts.set(item.id, item);
        }
      }
      setProducts(Array.from(mergedProducts.values()));

      const mergedCoupons = new Map<string, Coupon>();
      for (const c of SEED_COUPONS) {
        mergedCoupons.set(c.id, c);
      }
      if (!couponsSnap.empty) {
        for (const d of couponsSnap.docs) {
          const item = { id: d.id, ...(d.data() as Omit<Coupon, 'id'>) };
          mergedCoupons.set(item.id, item);
        }
      }
      setCoupons(Array.from(mergedCoupons.values()));

      if (settingsSnap.exists()) {
        setStoreSettings(settingsSnap.data() as StoreSettings);
      }
    } catch (err) {
      if (isOfflineFirestoreError(err)) {
        console.warn('Firestore offline; showing cached catalog until back online.');
      } else {
        console.error('Using default catalog until Firestore catalog is synced:', err);
      }
      setProducts((prev) => (prev.length > 0 ? prev : SEED_PRODUCTS));
      setCoupons((prev) => (prev.length > 0 ? prev : SEED_COUPONS));
    }
  }, []);

  useEffect(() => {
    void loadCatalog();
    const handleOnline = () => {
      void loadCatalog();
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [loadCatalog]);

  // Observe Firebase Auth state and load private user profile + RBAC role flags
  useEffect(() => {
    const syncRoleAndProfile = async (user: User) => {
      const verifiedOwner = Boolean(user.emailVerified && user.email === ADMIN_EMAIL);
      let adminFlag = verifiedOwner;
      let staffFlag = false;

      if (typeof navigator === 'undefined' || navigator.onLine) {
        try {
          const [adminDoc, staffDoc, userDoc] = await Promise.all([
            getDoc(doc(db, 'admins', user.uid)),
            getDoc(doc(db, 'staff', user.uid)),
            getDoc(doc(db, 'users', user.uid)),
          ]);
          if (adminDoc.exists()) adminFlag = true;
          if (staffDoc.exists()) staffFlag = true;
          if (userDoc.exists()) {
            const data = userDoc.data() as UserProfile;
            setProfile(data);
            if (data.defaultCity) {
              setSelectedCityLabel(`${data.defaultCity} · ${storeSettings.estimatedMinutes}`);
            }
            if (typeof data.defaultLat === 'number' && typeof data.defaultLng === 'number') {
              setDeliveryPin({ lat: data.defaultLat, lng: data.defaultLng });
            }
          }
        } catch (err) {
          if (isOfflineFirestoreError(err)) {
            console.warn('Firestore offline; using verified session role until reconnected.');
          } else {
            console.error('Role/profile lookup notice:', err);
          }
        }
      }

      setIsAdmin(adminFlag);
      setIsStaff(staffFlag);
      setAuthReady(true);
    };

    const unsub = onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
      if (!user) {
        setProfile(null);
        setIsAdmin(false);
        setIsStaff(false);
        setAuthReady(true);
        return;
      }
      void syncRoleAndProfile(user);
    });

    const handleOnline = () => {
      if (auth.currentUser) {
        void syncRoleAndProfile(auth.currentUser);
      }
    };
    window.addEventListener('online', handleOnline);

    return () => {
      unsub();
      window.removeEventListener('online', handleOnline);
    };
  }, [storeSettings.estimatedMinutes]);

  const handleSignIn = async () => {
    try {
      await signInWithPopup(auth, googleAuthProvider);
      setAccountOpen(false);
      showToast('Signed in to MasalaMart.');
    } catch (err) {
      console.error('Sign-in cancelled or failed:', err);
      showToast('Sign-in was not completed.');
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setAccountOpen(false);
    setView('shop');
    showToast('Signed out.');
  };

  const handleAddToCart = (product: Product, weight: WeightOption, openDrawer = false) => {
    const variant = product.variants.find((v) => v.weight === weight) || product.variants[0];
    if (!variant) return;
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.productId === product.id && i.weight === weight);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: Math.min(20, next[idx].quantity + 1) };
        return next;
      }
      return [
        ...prev,
        {
          productId: product.id,
          name: product.name,
          subtitle: product.subtitle,
          imageUrl: product.imageUrl,
          visualType: product.visualType,
          accentColor: product.accentColor,
          weight,
          unitPrice: variant.discountPrice,
          originalPrice: variant.price,
          quantity: 1,
        },
      ];
    });
    if (openDrawer) {
      setCartOpen(true);
    } else {
      showToast(`Added ${product.name} (${weight}) to cart.`);
    }
  };

  const handleBuyNow = (product: Product, weight: WeightOption) => {
    handleAddToCart(product, weight, false);
    setCartOpen(false);
    setView('checkout');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleUpdateQty = (productId: string, weight: WeightOption, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.productId === productId && item.weight === weight
            ? { ...item, quantity: item.quantity + delta }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const handleRemoveItem = (productId: string, weight: WeightOption) => {
    setCart((prev) => prev.filter((item) => !(item.productId === productId && item.weight === weight)));
  };

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter !== 'All' && p.category !== categoryFilter) return false;
      if (collectionFilter === 'bestsellers' && !p.isBestSeller) return false;
      if (collectionFilter === 'featured' && !p.isFeatured) return false;
      if (collectionFilter === 'offers' && !p.isSpecialOffer) return false;
      if (collectionFilter === 'recent' && !p.isRecentlyAdded) return false;
      if (q) {
        const hay = `${p.name} ${p.subtitle} ${p.category} ${p.origin} ${p.description}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });
  }, [products, searchQuery, categoryFilter, collectionFilter]);

  const cartCount = cart.reduce((sum, i) => sum + i.quantity, 0);

  const scrollToSection = (sectionId: string) => {
    const el = document.getElementById(sectionId);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const quotaBanner = quotaExceeded ? (
    <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
      <span>
        Google Maps Platform quota reached. If you are the app owner, visit{' '}
        <a
          href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
          target="_blank"
          rel="noopener noreferrer"
          className="underline font-semibold text-amber-950 hover:text-amber-800"
        >
          maps developer site
        </a>{' '}
        for instructions to update your account.
      </span>
    </div>
  ) : null;

  // Dedicated standalone Owner / Admin App at /admin
  if (isAdminRoute) {
    return (
      <>
        {quotaBanner}
        <AdminAppShell
          authReady={authReady}
          user={authUser}
          isAdmin={isAdmin}
          products={products}
          coupons={coupons}
          storeSettings={storeSettings}
          onRefreshCatalog={() => void loadCatalog()}
          onSignIn={() => void handleSignIn()}
          onSignOut={() => void handleSignOut()}
          onOpenStorefront={() => navigateRoute('/')}
        />
        <OfflineIndicator />
        {toast && (
          <div className="fixed bottom-18 md:bottom-5 right-5 z-50 bg-[#0F301E] text-white px-4 py-2.5 rounded-lg shadow-lg text-xs font-medium animate-mm-pop-up">
            {toast}
          </div>
        )}
      </>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAF8] text-[#11221A] pb-16 md:pb-0">
      {/* Required Case A Google Maps Quota Banner */}
      {quotaBanner}

      <Header
        currentView={view}
        onNavigate={(next) => {
          setView(next);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        cartCount={cartCount}
        onOpenCart={() => setCartOpen(true)}
        isStaff={isStaff}
        onScrollToSection={scrollToSection}
      />

      {/* Secondary storefront toolbar: location selector, search, account */}
      <div className="bg-white border-b border-[#E0E7E2]">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap md:flex-nowrap items-center justify-between gap-3">
          {(() => {
            const topZone = checkDeliveryZone(
              deliveryPin.lat,
              deliveryPin.lng,
              KHOKHRA_CENTER.lat,
              KHOKHRA_CENTER.lng,
              DELIVERY_RADIUS_KM
            );
            return (
              <button
                type="button"
                onClick={() => setLocationModalOpen(true)}
                className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                  topZone.allowed
                    ? 'text-[#11221A] hover:text-[#156B3F]'
                    : 'text-[#B42318] hover:text-[#912018]'
                }`}
              >
                <MapPin className={`w-3.5 h-3.5 ${topZone.allowed ? 'text-[#156B3F]' : 'text-[#B42318]'}`} />
                <span>{topZone.allowed ? selectedCityLabel : `Outside ${DELIVERY_RADIUS_KM} km (${topZone.distanceKm.toFixed(1)} km)`}</span>
              </button>
            );
          })()}

          <div className="relative flex-1 min-w-[200px] max-w-lg order-3 md:order-2 w-full">
            <Search className="w-4 h-4 text-[#52645B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (view !== 'shop') setView('shop');
              }}
              placeholder="Search Red Chilli, Haldi, Jeera, Garam Masala..."
              className="w-full pl-9 pr-3 py-1.5 text-sm bg-[#F8FAF8] border border-[#E0E7E2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#156B3F] focus:bg-white transition-colors"
              aria-label="Search spices and masalas"
            />
          </div>

          <div className="flex items-center gap-2 order-2 md:order-3 shrink-0">
            <PWAInstallButton appName="MasalaMart" label="Install App" variant="storefront" />
            <button
              type="button"
              onClick={() => setAccountOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg text-[#11221A] hover:bg-[#F1F5F2] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <UserIcon className="w-3.5 h-3.5 text-[#156B3F]" />
              <span>{authUser ? authUser.displayName?.split(' ')[0] || 'Account' : 'Sign In'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1">
        {view === 'shop' && (
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-12">
            {/* Editorial Campaign Hero */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              <div className="lg:col-span-5 bg-[#156B3F] text-white rounded-2xl p-7 sm:p-9 flex flex-col justify-between">
                <div className="space-y-4">
                  <p className="text-xs font-medium text-[#FEF08A]">
                    Freshly milled · Direct from Indian farms
                  </p>
                  <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight leading-[1.12] text-balance">
                    Pure Indian spices, delivered to your kitchen in minutes.
                  </h1>
                  <p className="text-sm text-white/85 leading-relaxed max-w-md">
                    Single-origin Red Chilli, Turmeric, Coriander, Cumin, Garam Masala, and custom masala boxes packed fresh every morning in 100g to 1kg sizes.
                  </p>
                </div>
                <div className="pt-6 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => scrollToSection('catalog-section')}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#EAB308] text-[#1A1A0A] text-sm font-semibold hover:bg-[#FACC15] transition-colors cursor-pointer"
                  >
                    Shop Spices
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCategoryFilter('Masala Combos');
                      scrollToSection('catalog-section');
                    }}
                    className="px-5 py-2.5 rounded-lg border border-white/35 text-white text-sm font-medium hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    Explore Combos
                  </button>
                </div>
              </div>

              <div className="lg:col-span-7 relative rounded-2xl overflow-hidden border border-[#E0E7E2] min-h-[260px] lg:min-h-[340px] bg-[#F3F2EE]">
                <img
                  src={HERO_BANNER_IMAGE}
                  alt="Freshly ground Indian spices in minimalist ceramic bowls"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </section>

            {/* Quick Trust Strip */}
            <section className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-y border-[#E0E7E2] py-5 text-sm">
              <div className="flex items-center gap-3">
                <Truck className="w-5 h-5 text-[#156B3F] shrink-0" />
                <div>
                  <p className="font-semibold text-[#11221A]">
                    Express {storeSettings.estimatedMinutes} · {DELIVERY_RADIUS_KM} km Khokhra Only
                  </p>
                  <p className="text-xs text-[#52645B]">
                    Serving within {DELIVERY_RADIUS_KM} km of Khokhra, Ahmedabad · Free above {formatINR(storeSettings.freeDeliveryThreshold)}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <ShieldCheck className="w-5 h-5 text-[#156B3F] shrink-0" />
                <div>
                  <p className="font-semibold text-[#11221A]">Zero Artificial Color</p>
                  <p className="text-xs text-[#52645B]">Cold-ground small batches for full aroma</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <Bell className="w-5 h-5 text-[#156B3F] shrink-0" />
                <div>
                  <p className="font-semibold text-[#11221A]">Live Order Tracking</p>
                  <p className="text-xs text-[#52645B]">Instant confirmation to doorstep handover</p>
                </div>
              </div>
            </section>

            {/* Unified Spice Catalog Section */}
            <section id="catalog-section" className="space-y-6 scroll-mt-24">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                <div>
                  <h2 className="font-display text-2xl font-bold text-[#11221A]">
                    Fresh Masala Collection
                  </h2>
                  <p className="text-sm text-[#52645B] mt-0.5 tabular-nums">
                    Showing {filteredProducts.length} of {products.length} spices
                    {searchQuery ? ` matching “${searchQuery}”` : ''}
                  </p>
                </div>

                {/* Collection Tabs */}
                <div className="flex items-center gap-1 p-1 bg-[#F1F5F2] rounded-lg overflow-x-auto no-scrollbar w-full md:w-fit">
                  {(
                    [
                      ['all', 'All'],
                      ['bestsellers', 'Best Sellers'],
                      ['featured', 'Featured'],
                      ['offers', 'Special Offers'],
                      ['recent', 'New Arrivals'],
                    ] as [CollectionFilter, string][]
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setCollectionFilter(key)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        collectionFilter === key
                          ? 'bg-white text-[#11221A] shadow-sm'
                          : 'text-[#52645B] hover:text-[#11221A]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Category Filter Strip */}
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                {(['All', 'Ground Spices', 'Whole Spices', 'Blended Masalas', 'Masala Combos'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={`px-4 py-2 text-xs font-semibold rounded-lg border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      categoryFilter === cat
                        ? 'bg-[#156B3F] text-white border-[#156B3F]'
                        : 'bg-white text-[#11221A] border-[#E0E7E2] hover:border-[#156B3F]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              {filteredProducts.length === 0 ? (
                <div className="bg-white border border-[#E0E7E2] rounded-2xl p-12 text-center">
                  <p className="text-base font-semibold text-[#11221A]">No spices matched your filter</p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setCategoryFilter('All');
                      setCollectionFilter('all');
                    }}
                    className="mt-4 px-4 py-2 text-xs font-semibold rounded-lg bg-[#156B3F] text-white cursor-pointer"
                  >
                    Reset Filters
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                  {filteredProducts.map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      onSelectProduct={(p) => {
                        setSelectedProduct(p);
                        setView('product');
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      onAddToCart={handleAddToCart}
                      onBuyNow={handleBuyNow}
                    />
                  ))}
                </div>
              )}
            </section>

            {/* Special Offers / Coupons Section */}
            <section id="offers-section" className="scroll-mt-24 bg-[#FEF9E6] border border-[#F0D97C] rounded-2xl p-6 sm:p-8 space-y-5">
              <div>
                <h2 className="font-display text-2xl font-bold text-[#11221A]">
                  Special Offers & Promo Codes
                </h2>
                <p className="text-sm text-[#52645B] mt-1">
                  Apply any active code inside your shopping cart during checkout.
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {coupons
                  .filter((c) => c.active)
                  .map((coupon) => (
                    <div
                      key={coupon.id}
                      className="bg-white border border-[#E0E7E2] rounded-xl p-5 flex flex-col justify-between gap-4"
                    >
                      <div>
                        <p className="font-mono text-lg font-bold text-[#156B3F]">{coupon.code}</p>
                        <p className="text-xs text-[#52645B] mt-1 leading-relaxed">
                          {coupon.description}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(coupon.code);
                          setCopiedCode(coupon.code);
                          showToast(`Coupon ${coupon.code} copied.`);
                          window.setTimeout(() => setCopiedCode(''), 2000);
                        }}
                        className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-[#156B3F] text-[#156B3F] text-xs font-semibold hover:bg-[#E8F4ED] transition-colors cursor-pointer"
                      >
                        {copiedCode === coupon.code ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            Copy Code
                          </>
                        )}
                      </button>
                    </div>
                  ))}
              </div>
            </section>
          </div>
        )}

        {view === 'product' && selectedProduct && (
          <ProductDetailView
            product={selectedProduct}
            onBack={() => setView('shop')}
            onAddToCart={handleAddToCart}
            onBuyNow={handleBuyNow}
            user={authUser}
            isAdmin={isAdmin}
            onRequestSignIn={() => setAccountOpen(true)}
            storeSettings={storeSettings}
          />
        )}

        {view === 'checkout' && (
          <CheckoutView
            items={cart}
            appliedCoupon={appliedCoupon}
            storeSettings={storeSettings}
            user={authUser}
            profile={profile}
            initialPin={deliveryPin}
            onRequestSignIn={() => setAccountOpen(true)}
            onBack={() => setView('shop')}
            onOrderSuccess={() => {
              setAppliedCoupon(null);
            }}
            onClearCart={() => setCart([])}
            onViewOrders={() => {
              setView('orders');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}

        {view === 'orders' && (
          <OrdersView
            user={authUser}
            onRequestSignIn={() => setAccountOpen(true)}
            onShopNow={() => setView('shop')}
            storeSettings={storeSettings}
          />
        )}

        {view === 'delivery' && authUser && (isAdmin || isStaff) && (
          <DeliveryView
            user={authUser}
            isAdmin={isAdmin}
            storeSettings={storeSettings}
          />
        )}
      </main>

      {/* Footer */}
      <footer className="bg-white border-t border-[#E0E7E2] mt-12">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#52645B]">
          <div>
            <p className="font-display text-sm font-bold text-[#156B3F]">MasalaMart</p>
            <p className="mt-1">{storeSettings.storeAddress}</p>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <PWAInstallButton appName="MasalaMart" label="Get Mobile App" variant="storefront" />
            <button type="button" onClick={() => setView('shop')} className="hover:text-[#11221A] cursor-pointer">
              Shop
            </button>
            <button type="button" onClick={() => setView('orders')} className="hover:text-[#11221A] cursor-pointer">
              Track Order
            </button>
            <button type="button" onClick={() => setAccountOpen(true)} className="hover:text-[#11221A] cursor-pointer">
              Account
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => navigateRoute('/admin')}
                className="hover:text-[#156B3F] font-medium cursor-pointer"
              >
                Owner App
              </button>
            )}
            <span>© {new Date().getFullYear()} MasalaMart</span>
          </div>
        </div>
      </footer>

      {/* Cart Drawer */}
      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        items={cart}
        coupons={coupons}
        appliedCoupon={appliedCoupon}
        onApplyCoupon={setAppliedCoupon}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveItem}
        storeSettings={storeSettings}
        onProceedToCheckout={() => {
          setCartOpen(false);
          setView('checkout');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />

      {/* Account Modal */}
      <AccountModal
        open={accountOpen}
        onClose={() => setAccountOpen(false)}
        user={authUser}
        profile={profile}
        isAdmin={isAdmin}
        isStaff={isStaff}
        onSignIn={() => void handleSignIn()}
        onSignOut={() => void handleSignOut()}
        onProfileSaved={(saved) => {
          setProfile(saved);
          if (saved.defaultCity) {
            setSelectedCityLabel(`${saved.defaultCity} · ${storeSettings.estimatedMinutes}`);
          }
        }}
      />

      {/* Location Picker Modal */}
      {locationModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Select delivery location">
          <div className="fixed inset-0 bg-[#11221A]/40" onClick={() => setLocationModalOpen(false)} />
          <div className="relative z-10 w-full max-w-lg bg-white border border-[#E0E7E2] rounded-2xl p-6 space-y-4 animate-mm-pop-up">
            <div className="flex justify-between items-center">
              <h2 className="font-display text-lg font-semibold text-[#11221A]">
                Choose Delivery Location
              </h2>
              <button
                type="button"
                onClick={() => setLocationModalOpen(false)}
                className="p-1.5 rounded-lg text-[#52645B] hover:bg-[#F1F5F2] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <LocationPickerMap
              lat={deliveryPin.lat}
              lng={deliveryPin.lng}
              onSelect={(loc) => {
                setDeliveryPin({ lat: loc.lat, lng: loc.lng });
                const cityText = loc.city || loc.address?.split(',')[0] || 'Khokhra';
                const check = checkDeliveryZone(
                  loc.lat,
                  loc.lng,
                  KHOKHRA_CENTER.lat,
                  KHOKHRA_CENTER.lng,
                  DELIVERY_RADIUS_KM
                );
                setSelectedCityLabel(
                  check.allowed
                    ? `${cityText} · ${check.distanceKm.toFixed(1)} km`
                    : `${cityText} · Outside ${DELIVERY_RADIUS_KM} km`
                );
              }}
            />
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setLocationModalOpen(false)}
                className="px-5 py-2 rounded-lg bg-[#156B3F] text-white text-xs font-semibold hover:bg-[#0F5230] cursor-pointer"
              >
                Confirm Location
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Native-App-Style Bottom Navigation */}
      <CustomerBottomNav
        currentView={view}
        cartCount={cartCount}
        onHome={() => {
          setView('shop');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onOffers={() => {
          if (view !== 'shop') {
            setView('shop');
            window.setTimeout(() => scrollToSection('offers-section'), 80);
          } else {
            scrollToSection('offers-section');
          }
        }}
        onOrders={() => {
          setView('orders');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onOpenCart={() => setCartOpen(true)}
        onOpenAccount={() => setAccountOpen(true)}
      />

      <OfflineIndicator />

      {/* Subtle Toast */}
      {toast && (
        <div className="fixed bottom-18 md:bottom-5 right-5 z-50 bg-[#11221A] text-white px-4 py-2.5 rounded-lg shadow-lg text-xs font-medium animate-mm-pop-up">
          {toast}
        </div>
      )}
    </div>
  );
}

export default function App() {
  if (MAPS_API_KEY) {
    return (
      <APIProvider apiKey={MAPS_API_KEY} language="en" region="IN">
        <AppShell />
      </APIProvider>
    );
  }
  return <AppShell />;
}
