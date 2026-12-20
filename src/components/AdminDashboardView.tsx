import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  Bell,
  Check,
  ExternalLink,
  ImagePlus,
  Mail,
  MapPin,
  Navigation,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { DEFAULT_STORE_SETTINGS, SEED_COUPONS, SEED_PRODUCTS } from '../data/seedCatalog';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  buildGoogleMapsNavigateUrl,
  buildWhatsAppOrderUrl,
  formatDateTime,
  formatINR,
  getStatusLabel,
  getStatusTone,
  getTimestampMs,
  isSafeHttpOrLocalUrl,
} from '../lib/format';
import { requestPushPermissionAndRegister, showLocalOrderNotification } from '../lib/notifications';
import type {
  AppNotification,
  Coupon,
  DeliveryStaff,
  Order,
  OrderStatus,
  Product,
  ProductCategory,
  ProductVariant,
  StoreSettings,
  UserProfile,
} from '../types';
import { OrderMapPreview } from './LocationPickerMap';
import { SpiceArtwork } from './SpiceArtwork';

function compressImageToDataUrl(file: File, maxDim = 720, quality = 0.78): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Please choose a valid image file (JPG, PNG, or WebP).'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.onload = () => {
      const src = typeof reader.result === 'string' ? reader.result : '';
      const img = new Image();
      img.onerror = () => reject(new Error('Could not process this image format.'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas is unavailable in this browser.'));
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        let q = quality;
        let dataUrl = canvas.toDataURL('image/jpeg', q);
        while (dataUrl.length > 320000 && q > 0.35) {
          q -= 0.1;
          dataUrl = canvas.toDataURL('image/jpeg', q);
        }
        if (dataUrl.length > 345000) {
          reject(new Error('Image is still too large after compression. Try a smaller photo or paste an image URL.'));
          return;
        }
        resolve(dataUrl);
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}

export type AdminTab = 'overview' | 'orders' | 'customers' | 'products' | 'staff' | 'coupons';

interface AdminDashboardViewProps {
  user: { uid: string; displayName: string | null; email: string | null };
  products: Product[];
  coupons: Coupon[];
  storeSettings: StoreSettings;
  onRefreshCatalog: () => void;
  controlledTab?: AdminTab;
  onTabChange?: (tab: AdminTab) => void;
}

const EMPTY_VARIANTS: ProductVariant[] = [
  { weight: '100g', price: 90, discountPrice: 75 },
  { weight: '250g', price: 210, discountPrice: 175 },
  { weight: '500g', price: 395, discountPrice: 329 },
  { weight: '1kg', price: 760, discountPrice: 639 },
];

export function AdminDashboardView({
  user,
  products,
  coupons,
  storeSettings,
  onRefreshCatalog,
  controlledTab,
  onTabChange,
}: AdminDashboardViewProps) {
  const [internalTab, setInternalTab] = useState<AdminTab>('overview');
  const tab = controlledTab ?? internalTab;
  const setTab = (next: AdminTab) => {
    setInternalTab(next);
    onTabChange?.(next);
  };
  const [orders, setOrders] = useState<Order[]>([]);
  const [staff, setStaff] = useState<DeliveryStaff[]>([]);
  const [customers, setCustomers] = useState<UserProfile[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [orderSearch, setOrderSearch] = useState('');
  const [customerSearch, setCustomerSearch] = useState('');
  const [seeding, setSeeding] = useState(false);
  const [toast, setToast] = useState('');
  const [notifStatus, setNotifStatus] = useState('');
  const seenOrderIdsRef = useRef<Set<string>>(new Set());
  const initialOrdersLoadedRef = useRef(false);

  // Product editor state
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [pName, setPName] = useState('');
  const [pSubtitle, setPSubtitle] = useState('');
  const [pDesc, setPDesc] = useState('');
  const [pCategory, setPCategory] = useState<ProductCategory>('Ground Spices');
  const [pOrigin, setPOrigin] = useState('');
  const [pStock, setPStock] = useState(50);
  const [pInStock, setPInStock] = useState(true);
  const [pBestSeller, setPBestSeller] = useState(false);
  const [pFeatured, setPFeatured] = useState(true);
  const [pOffer, setPOffer] = useState(false);
  const [pRecent, setPRecent] = useState(true);
  const [pImageUrl, setPImageUrl] = useState('');
  const [pImageBusy, setPImageBusy] = useState(false);
  const [pImageError, setPImageError] = useState('');
  const [pQuickPrice, setPQuickPrice] = useState('180');
  const [pSaving, setPSaving] = useState(false);
  const [pVariants, setPVariants] = useState<ProductVariant[]>(EMPTY_VARIANTS);

  // Staff form state
  const [sUid, setSUid] = useState('');
  const [sName, setSName] = useState('');
  const [sPhone, setSPhone] = useState('');
  const [sVehicle, setSVehicle] = useState('');

  // Coupon form state
  const [cCode, setCCode] = useState('');
  const [cType, setCType] = useState<'percent' | 'flat'>('percent');
  const [cValue, setCValue] = useState(10);
  const [cMinOrder, setCMinOrder] = useState(299);
  const [cMaxDisc, setCMaxDisc] = useState(150);
  const [cDesc, setCDesc] = useState('');

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 3200);
  };

  useEffect(() => {
    const ordersQ = query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(100));
    const unsubOrders = onSnapshot(
      ordersQ,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) }));
        if (initialOrdersLoadedRef.current) {
          for (const ord of list) {
            if (!seenOrderIdsRef.current.has(ord.id) && ord.status === 'placed') {
              showLocalOrderNotification(
                `New Order ${ord.orderNumber}`,
                `${ord.customerName} ordered ${formatINR(ord.totalAmount)} (${ord.paymentMethod}).`
              );
              showToast(`New order received: ${ord.orderNumber}`);
            }
          }
        }
        list.forEach((o) => seenOrderIdsRef.current.add(o.id));
        initialOrdersLoadedRef.current = true;
        setOrders(list);
        if (!selectedOrderId && list.length > 0) {
          setSelectedOrderId(list[0].id);
        }
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'orders')
    );

    const notifQ = query(
      collection(db, 'notifications'),
      where('targetRole', '==', 'admin'),
      limit(40)
    );
    const unsubNotif = onSnapshot(
      notifQ,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<AppNotification, 'id'>) }))
          .sort((a, b) => getTimestampMs(b.createdAt) - getTimestampMs(a.createdAt))
          .slice(0, 20);
        setNotifications(list);
      },
      (err) => {
        console.error('Notification stream notice:', err);
      }
    );

    const loadAdminLists = async () => {
      try {
        const [usersSnap, staffSnap] = await Promise.all([
          getDocs(query(collection(db, 'users'), limit(100))),
          getDocs(query(collection(db, 'staff'), limit(50))),
        ]);
        setCustomers(
          usersSnap.docs.map((d) => ({
            ...(d.data() as UserProfile),
            uid: (d.data() as UserProfile).uid || d.id,
          }))
        );
        setStaff(
          staffSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DeliveryStaff, 'id'>) }))
        );
      } catch (err) {
        console.error('Could not load customers/staff:', err);
      }
    };
    void loadAdminLists();

    return () => {
      unsubOrders();
      unsubNotif();
    };
  }, []);

  const metrics = useMemo(() => {
    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();

    let totalSales = 0;
    let todayRevenue = 0;
    let monthlyRevenue = 0;
    let pendingOrders = 0;
    let completedOrders = 0;
    let cancelledOrders = 0;

    for (const o of orders) {
      const ts = getTimestampMs(o.createdAt);
      if (o.status === 'cancelled') {
        cancelledOrders += 1;
        continue;
      }
      totalSales += o.totalAmount;
      if (ts >= startOfDay) todayRevenue += o.totalAmount;
      if (ts >= startOfMonth) monthlyRevenue += o.totalAmount;
      if (o.status === 'delivered') completedOrders += 1;
      else pendingOrders += 1;
    }

    const dailyMap: Record<string, number> = {};
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const label = d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
      dailyMap[label] = 0;
    }
    for (const o of orders) {
      if (o.status === 'cancelled') continue;
      const ms = getTimestampMs(o.createdAt);
      if (!ms) continue;
      const label = new Date(ms).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
      if (label in dailyMap) dailyMap[label] += o.totalAmount;
    }

    const chartData = Object.entries(dailyMap).map(([day, revenue]) => ({ day, revenue }));

    return {
      totalSales,
      totalOrders: orders.length,
      pendingOrders,
      completedOrders,
      cancelledOrders,
      totalCustomers: Math.max(customers.length, new Set(orders.map((o) => o.userId)).size),
      todayRevenue,
      monthlyRevenue,
      chartData,
    };
  }, [orders, customers.length]);

  const customerDirectory = useMemo(() => {
    interface CustomerSummary {
      uid: string;
      displayName: string;
      email: string;
      phone: string;
      address: string;
      city: string;
      pincode: string;
      orderCount: number;
      totalSpend: number;
      lastOrderMs: number;
    }

    const map = new Map<string, CustomerSummary>();

    for (const c of customers) {
      map.set(c.uid, {
        uid: c.uid,
        displayName: c.displayName || 'Customer',
        email: c.email || '',
        phone: c.phone || '',
        address: c.defaultAddress || '',
        city: c.defaultCity || '',
        pincode: c.defaultPincode || '',
        orderCount: 0,
        totalSpend: 0,
        lastOrderMs: 0,
      });
    }

    for (const o of orders) {
      const existing = map.get(o.userId);
      const ms = getTimestampMs(o.createdAt);
      const spent = o.status === 'cancelled' ? 0 : o.totalAmount;
      if (existing) {
        existing.orderCount += 1;
        existing.totalSpend += spent;
        if (ms > existing.lastOrderMs) existing.lastOrderMs = ms;
        if (!existing.phone && o.customerPhone) existing.phone = o.customerPhone;
        if (!existing.email && o.customerEmail) existing.email = o.customerEmail;
        if (!existing.address && o.deliveryAddress) existing.address = o.deliveryAddress;
        if (!existing.city && o.deliveryCity) existing.city = o.deliveryCity;
        if (!existing.pincode && o.deliveryPincode) existing.pincode = o.deliveryPincode;
        if ((!existing.displayName || existing.displayName === 'Customer') && o.customerName) {
          existing.displayName = o.customerName;
        }
      } else {
        map.set(o.userId, {
          uid: o.userId,
          displayName: o.customerName || 'Customer',
          email: o.customerEmail || '',
          phone: o.customerPhone || '',
          address: o.deliveryAddress || '',
          city: o.deliveryCity || '',
          pincode: o.deliveryPincode || '',
          orderCount: 1,
          totalSpend: spent,
          lastOrderMs: ms,
        });
      }
    }

    const q = customerSearch.trim().toLowerCase();
    return Array.from(map.values())
      .filter((c) => {
        if (!q) return true;
        return `${c.displayName} ${c.email} ${c.phone} ${c.address} ${c.city} ${c.pincode}`
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => b.totalSpend - a.totalSpend || b.lastOrderMs - a.lastOrderMs);
  }, [customers, orders, customerSearch]);

  const handleSeedCatalog = async () => {
    setSeeding(true);
    try {
      await setDoc(doc(db, 'settings', 'store'), DEFAULT_STORE_SETTINGS);
      for (const product of SEED_PRODUCTS) {
        const { id, ...rest } = product;
        await setDoc(doc(db, 'products', id), {
          ...rest,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      for (const coupon of SEED_COUPONS) {
        const { id, ...rest } = coupon;
        await setDoc(doc(db, 'coupons', id), rest);
      }
      onRefreshCatalog();
      showToast(`Full catalog (${SEED_PRODUCTS.length} masalas, ${SEED_COUPONS.length} coupons & Khokhra 2 km settings) synced!`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'products');
    } finally {
      setSeeding(false);
    }
  };

  const sendCustomerNotification = async (order: Order, nextStatus: OrderStatus) => {
    try {
      await addDoc(collection(db, 'notifications'), {
        targetRole: 'customer',
        recipientUid: order.userId,
        senderUid: user.uid,
        orderId: order.id,
        orderNumber: order.orderNumber,
        title: `Order ${order.orderNumber}: ${getStatusLabel(nextStatus)}`,
        body: `Your MasalaMart order status has been updated to "${getStatusLabel(nextStatus)}".`,
        read: false,
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      console.error('Could not notify customer:', err);
    }
  };

  const handleUpdateOrderStatus = async (order: Order, status: OrderStatus, reason?: string) => {
    try {
      const updates: Record<string, unknown> = {
        status,
        updatedAt: serverTimestamp(),
      };
      if (status === 'delivered') {
        updates.deliveredAt = new Date().toISOString();
      }
      if (reason) {
        updates.rejectionReason = reason.slice(0, 300);
      }
      await updateDoc(doc(db, 'orders', order.id), updates);
      await sendCustomerNotification(order, status);
      showToast(`${order.orderNumber} updated to ${getStatusLabel(status)}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
    }
  };

  const handleMarkPaid = async (order: Order) => {
    try {
      await updateDoc(doc(db, 'orders', order.id), {
        paymentStatus: 'PAID',
        updatedAt: serverTimestamp(),
      });
      showToast(`Marked ${order.orderNumber} as Paid.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
    }
  };

  const handleAssignDelivery = async (order: Order, staffUid: string) => {
    try {
      let name = '';
      let phone = '';
      if (staffUid === user.uid) {
        name = `${user.displayName || 'Store Owner'} (Owner)`;
        phone = storeSettings.storePhone;
      } else {
        const person = staff.find((s) => s.uid === staffUid);
        if (!person) return;
        name = person.name;
        phone = person.phone;
      }
      await updateDoc(doc(db, 'orders', order.id), {
        deliveryStaffId: staffUid,
        deliveryStaffName: name.slice(0, 120),
        deliveryStaffPhone: phone.slice(0, 24),
        updatedAt: serverTimestamp(),
      });
      await addDoc(collection(db, 'notifications'), {
        targetRole: 'delivery',
        recipientUid: staffUid,
        senderUid: user.uid,
        orderId: order.id,
        orderNumber: order.orderNumber,
        title: `Assigned Delivery: ${order.orderNumber}`,
        body: `Deliver to ${order.customerName} at ${order.deliveryAddress}.`,
        read: false,
        createdAt: serverTimestamp(),
      });
      showToast(`Assigned ${order.orderNumber} to ${name}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
    }
  };

  const applyQuickPrice = (rawBasePrice: string) => {
    setPQuickPrice(rawBasePrice);
    const base250 = Math.max(1, Math.round(Number(rawBasePrice) || 0));
    if (!Number.isFinite(base250) || base250 <= 0) return;
    const p100 = Math.max(1, Math.round(base250 * 0.44));
    const p500 = Math.max(1, Math.round(base250 * 1.9));
    const p1kg = Math.max(1, Math.round(base250 * 3.65));
    setPVariants([
      { weight: '100g', price: Math.round(p100 * 1.15), discountPrice: p100 },
      { weight: '250g', price: Math.round(base250 * 1.15), discountPrice: base250 },
      { weight: '500g', price: Math.round(p500 * 1.15), discountPrice: p500 },
      { weight: '1kg', price: Math.round(p1kg * 1.15), discountPrice: p1kg },
    ]);
  };

  const handleImageFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPImageError('');
    setPImageBusy(true);
    try {
      const compressed = await compressImageToDataUrl(file);
      setPImageUrl(compressed);
    } catch (err) {
      setPImageError(err instanceof Error ? err.message : 'Could not load image.');
    } finally {
      setPImageBusy(false);
    }
  };

  const openNewProductModal = () => {
    setEditingProduct(null);
    setPName('');
    setPSubtitle('');
    setPDesc('');
    setPCategory('Ground Spices');
    setPOrigin('Gujarat');
    setPStock(60);
    setPInStock(true);
    setPBestSeller(false);
    setPFeatured(true);
    setPOffer(false);
    setPRecent(true);
    setPImageUrl('');
    setPImageError('');
    setPQuickPrice('175');
    setPVariants(EMPTY_VARIANTS.map((v) => ({ ...v })));
    setProductModalOpen(true);
  };

  const openEditProductModal = (product: Product) => {
    setEditingProduct(product);
    setPName(product.name);
    setPSubtitle(product.subtitle);
    setPDesc(product.description);
    setPCategory(product.category);
    setPOrigin(product.origin);
    setPStock(product.stock);
    setPInStock(product.inStock);
    setPBestSeller(product.isBestSeller);
    setPFeatured(product.isFeatured);
    setPOffer(product.isSpecialOffer);
    setPRecent(product.isRecentlyAdded);
    setPImageUrl(product.imageUrl || '');
    setPImageError('');
    const v250 = product.variants.find((v) => v.weight === '250g') || product.variants[0];
    setPQuickPrice(String(v250?.discountPrice ?? 175));
    setPVariants(product.variants.map((v) => ({ ...v })));
    setProductModalOpen(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pName.trim().length < 2) return;
    const cleanImg = pImageUrl.trim();
    if (cleanImg && !isSafeHttpOrLocalUrl(cleanImg)) {
      setPImageError('Please upload a JPG/PNG/WebP photo or enter a valid https:// image link.');
      return;
    }
    if (cleanImg.length > 350000) {
      setPImageError('Image is too large. Please upload a smaller photo or use an https:// link.');
      return;
    }

    const slugId =
      editingProduct?.id ||
      pName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '')
        .slice(0, 60) ||
      `spice-${Date.now()}`;

    setPSaving(true);
    try {
      await setDoc(doc(db, 'products', slugId), {
        name: pName.trim().slice(0, 120),
        subtitle: pSubtitle.trim().slice(0, 120),
        description: pDesc.trim().slice(0, 1200) || 'Freshly packed Indian spice from MasalaMart.',
        category: pCategory,
        origin: pOrigin.trim().slice(0, 100) || 'India',
        imageUrl: cleanImg,
        visualType: cleanImg ? 'photo' : editingProduct?.visualType || 'botanical_kitchen_king',
        accentColor: editingProduct?.accentColor || '#156B3F',
        variants: pVariants.map((v) => ({
          weight: v.weight,
          price: Math.max(1, Number(v.price) || 1),
          discountPrice: Math.max(1, Number(v.discountPrice) || Number(v.price) || 1),
        })),
        stock: Math.max(0, Number(pStock) || 0),
        inStock: pInStock,
        isBestSeller: pBestSeller,
        isFeatured: pFeatured,
        isSpecialOffer: pOffer,
        isRecentlyAdded: pRecent,
        ratingAvg: editingProduct?.ratingAvg ?? 4.8,
        reviewCount: editingProduct?.reviewCount ?? 0,
        createdAt: editingProduct?.createdAt || serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setProductModalOpen(false);
      onRefreshCatalog();
      showToast(`Saved product: ${pName}`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `products/${slugId}`);
    } finally {
      setPSaving(false);
    }
  };

  const handleDeleteProduct = async (productId: string) => {
    try {
      await deleteDoc(doc(db, 'products', productId));
      onRefreshCatalog();
      showToast('Product removed from catalog.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `products/${productId}`);
    }
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    const uid = sUid.trim() || `staff-${Date.now()}`;
    if (!/^[a-zA-Z0-9_-]+$/.test(uid)) {
      showToast('Staff UID may only contain letters, numbers, underscores, and hyphens.');
      return;
    }
    try {
      await setDoc(doc(db, 'staff', uid), {
        uid,
        name: sName.trim().slice(0, 120),
        phone: sPhone.trim().slice(0, 24),
        vehicle: sVehicle.trim().slice(0, 80) || 'Two-wheeler',
        active: true,
        createdAt: serverTimestamp(),
      });
      setStaff((prev) => [
        ...prev.filter((s) => s.uid !== uid),
        { id: uid, uid, name: sName.trim(), phone: sPhone.trim(), vehicle: sVehicle.trim(), active: true },
      ]);
      setSUid('');
      setSName('');
      setSPhone('');
      setSVehicle('');
      showToast('Delivery staff member added.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `staff/${uid}`);
    }
  };

  const handleAddCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = cCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cleanCode.length < 3) {
      showToast('Coupon code must be at least 3 alphanumeric characters.');
      return;
    }
    const id = `coupon-${cleanCode.toLowerCase()}`;
    try {
      await setDoc(doc(db, 'coupons', id), {
        code: cleanCode,
        type: cType,
        value: Math.max(1, Number(cValue) || 1),
        minOrder: Math.max(0, Number(cMinOrder) || 0),
        maxDiscount: Math.max(0, Number(cMaxDisc) || 0),
        description: cDesc.trim().slice(0, 200) || `Save with ${cleanCode}`,
        active: true,
      });
      setCCode('');
      setCDesc('');
      onRefreshCatalog();
      showToast(`Coupon ${cleanCode} created.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `coupons/${id}`);
    }
  };

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (!q) return true;
      return `${o.orderNumber} ${o.customerName} ${o.customerEmail} ${o.customerPhone} ${o.deliveryAddress} ${o.deliveryCity} ${o.deliveryPincode} ${o.paymentRef}`
        .toLowerCase()
        .includes(q);
    });
  }, [orders, statusFilter, orderSearch]);
  const activeOrder = filteredOrders.find((o) => o.id === selectedOrderId) || filteredOrders[0] || null;
  const unreadNotifs = notifications.filter((n) => n.targetRole === 'admin' && !n.read).length;

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Header row */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#11221A]">
            Owner Console
          </h1>
          <p className="text-sm text-[#52645B] mt-0.5">
            Live order intake, product catalog, revenue metrics, and delivery dispatch.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={async () => {
              const res = await requestPushPermissionAndRegister();
              setNotifStatus(res.message);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-[#E0E7E2] bg-white text-[#11221A] hover:border-[#156B3F] cursor-pointer"
          >
            <Bell className="w-3.5 h-3.5 text-[#156B3F]" />
            Enable Order Alerts {unreadNotifs > 0 ? `(${unreadNotifs})` : ''}
          </button>
          <button
            type="button"
            disabled={seeding}
            onClick={() => void handleSeedCatalog()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#156B3F] text-white hover:bg-[#0F5230] disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${seeding ? 'animate-spin' : ''}`} />
            {seeding ? 'Syncing...' : `Sync All Masalas (${SEED_PRODUCTS.length})`}
          </button>
        </div>
      </div>

      {toast && (
        <div className="px-4 py-2.5 rounded-lg bg-[#11221A] text-white text-xs font-medium flex items-center justify-between animate-mm-fade-in">
          <span>{toast}</span>
          <button type="button" onClick={() => setToast('')} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {notifStatus && (
        <div className="px-4 py-2.5 rounded-lg bg-[#E8F4ED] border border-[#C6E0D0] text-xs text-[#11221A] flex items-center justify-between">
          <span>{notifStatus}</span>
          <button type="button" onClick={() => setNotifStatus('')} className="cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Segmented Navigation Tabs */}
      <div className="flex items-center gap-1 p-1 bg-[#F1F5F2] rounded-xl overflow-x-auto no-scrollbar w-full sm:w-fit">
        {(
          [
            ['overview', 'Overview'],
            ['orders', `Orders (${orders.length})`],
            ['customers', `Customers (${customerDirectory.length})`],
            ['products', `Products (${products.length})`],
            ['staff', 'Delivery Staff'],
            ['coupons', 'Coupons'],
          ] as [AdminTab, string][]
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === key
                ? 'bg-white text-[#11221A] shadow-sm'
                : 'text-[#52645B] hover:text-[#11221A]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Overview Tab */}
      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              ['Total Sales', formatINR(metrics.totalSales)],
              ['Today’s Revenue', formatINR(metrics.todayRevenue)],
              ['Monthly Revenue', formatINR(metrics.monthlyRevenue)],
              ['Total Customers', String(metrics.totalCustomers)],
              ['Total Orders', String(metrics.totalOrders)],
              ['Pending Orders', String(metrics.pendingOrders)],
              ['Completed Orders', String(metrics.completedOrders)],
              ['Cancelled Orders', String(metrics.cancelledOrders)],
            ].map(([label, val]) => (
              <div key={label} className="bg-white border border-[#E0E7E2] rounded-xl p-5">
                <p className="text-xs text-[#52645B]">{label}</p>
                <p className="font-mono text-2xl font-bold text-[#11221A] tabular-nums mt-1.5">
                  {val}
                </p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 bg-white border border-[#E0E7E2] rounded-xl p-6">
              <h2 className="font-display text-base font-semibold text-[#11221A] mb-4">
                7-Day Revenue
              </h2>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={metrics.chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E0E7E2" vertical={false} />
                    <XAxis dataKey="day" tick={{ fontSize: 12, fill: '#52645B' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 12, fill: '#52645B' }} axisLine={false} tickLine={false} tickFormatter={(v) => `₹${v}`} />
                    <Tooltip formatter={(value) => [formatINR(Number(value)), 'Revenue']} />
                    <Bar dataKey="revenue" fill="#156B3F" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-4 bg-white border border-[#E0E7E2] rounded-xl p-6">
              <h2 className="font-display text-base font-semibold text-[#11221A] mb-3">
                Recent Notifications
              </h2>
              {notifications.length === 0 ? (
                <p className="text-xs text-[#52645B]">No alerts yet. New customer orders appear here instantly.</p>
              ) : (
                <div className="divide-y divide-[#E0E7E2] max-h-60 overflow-y-auto">
                  {notifications.slice(0, 8).map((n) => (
                    <div key={n.id} className="py-3 first:pt-0 text-xs">
                      <p className="font-semibold text-[#11221A]">{n.title}</p>
                      <p className="text-[#52645B] mt-0.5">{n.body}</p>
                      <p className="text-[11px] text-[#52645B] mt-1">{formatDateTime(n.createdAt)}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Orders Tab */}
      {tab === 'orders' && (
        <div className="space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {(['all', 'placed', 'confirmed', 'processing', 'ready', 'out_for_delivery', 'delivered', 'cancelled'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStatusFilter(s)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                    statusFilter === s
                      ? 'bg-[#156B3F] text-white border-[#156B3F]'
                      : 'bg-white text-[#52645B] border-[#E0E7E2] hover:text-[#11221A]'
                  }`}
                >
                  {s === 'all' ? 'All' : getStatusLabel(s)}
                </button>
              ))}
            </div>
            <div className="relative w-full md:w-72 shrink-0">
              <Search className="w-4 h-4 text-[#52645B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                placeholder="Search order #, name, phone, PIN..."
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-white border border-[#E0E7E2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#156B3F]"
                aria-label="Search orders"
              />
            </div>
          </div>

          {filteredOrders.length === 0 ? (
            <div className="bg-white border border-[#E0E7E2] rounded-xl p-10 text-center text-sm text-[#52645B]">
              No orders match this filter.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-5 space-y-2.5 max-h-[700px] overflow-y-auto pr-1">
                {filteredOrders.map((ord) => (
                  <button
                    key={ord.id}
                    type="button"
                    onClick={() => setSelectedOrderId(ord.id)}
                    className={`w-full text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                      activeOrder?.id === ord.id
                        ? 'bg-[#E8F4ED] border-[#156B3F]'
                        : 'bg-white border-[#E0E7E2] hover:border-[#156B3F]/40'
                    }`}
                  >
                    <div className="flex justify-between gap-2">
                      <span className="font-mono text-sm font-semibold text-[#11221A]">
                        {ord.orderNumber}
                      </span>
                      <span className={`text-xs ${getStatusTone(ord.status)}`}>
                        {getStatusLabel(ord.status)}
                      </span>
                    </div>
                    <p className="text-xs font-medium text-[#11221A] mt-1">
                      {ord.customerName} · <span className="text-[#52645B]">{ord.customerPhone}</span>
                    </p>
                    <p className="text-[11px] text-[#52645B] truncate mt-0.5">
                      {ord.deliveryCity} {ord.deliveryPincode ? `(${ord.deliveryPincode})` : ''} · {ord.items.length} item{ord.items.length === 1 ? '' : 's'}
                    </p>
                    <p className="text-xs text-[#52645B] mt-1 flex justify-between tabular-nums">
                      <span>{ord.paymentMethod} · {ord.paymentStatus}</span>
                      <span className="font-mono font-semibold text-[#11221A]">
                        {formatINR(ord.totalAmount)}
                      </span>
                    </p>
                  </button>
                ))}
              </div>

              {activeOrder && (
                <div className="lg:col-span-7 bg-white border border-[#E0E7E2] rounded-2xl p-6 space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#E0E7E2]">
                    <div>
                      <h2 className="font-mono text-xl font-bold text-[#11221A]">
                        {activeOrder.orderNumber}
                      </h2>
                      <p className="text-xs text-[#52645B] mt-0.5">
                        Placed {formatDateTime(activeOrder.createdAt)} · {activeOrder.paymentMethod} ({activeOrder.paymentStatus})
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {activeOrder.status === 'placed' && (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleUpdateOrderStatus(activeOrder, 'confirmed')}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#156B3F] text-white text-xs font-semibold hover:bg-[#0F5230] cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            Accept
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleUpdateOrderStatus(activeOrder, 'cancelled', 'Rejected by store owner.')}
                            className="px-3 py-1.5 rounded-lg border border-[#B42318]/40 text-[#B42318] text-xs font-semibold hover:bg-[#FEF3F2] cursor-pointer"
                          >
                            Reject
                          </button>
                        </>
                      )}
                      {activeOrder.paymentStatus !== 'PAID' && activeOrder.status !== 'cancelled' && (
                        <button
                          type="button"
                          onClick={() => void handleMarkPaid(activeOrder)}
                          className="px-3 py-1.5 rounded-lg border border-[#156B3F] text-[#156B3F] text-xs font-semibold hover:bg-[#E8F4ED] cursor-pointer"
                        >
                          Mark Paid
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Complete Customer & Payment Information */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm bg-[#F8FAF8] border border-[#E0E7E2] rounded-xl p-4">
                    <div className="space-y-1.5">
                      <p className="text-xs font-semibold text-[#52645B]">Customer Details</p>
                      <p className="font-semibold text-[#11221A]">{activeOrder.customerName}</p>
                      <a
                        href={`tel:${activeOrder.customerPhone}`}
                        className="flex items-center gap-1.5 text-xs text-[#156B3F] font-medium hover:underline"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        {activeOrder.customerPhone}
                      </a>
                      {activeOrder.customerEmail && (
                        <a
                          href={`mailto:${activeOrder.customerEmail}`}
                          className="flex items-center gap-1.5 text-xs text-[#34463D] hover:text-[#156B3F] hover:underline break-all"
                        >
                          <Mail className="w-3.5 h-3.5 shrink-0 text-[#52645B]" />
                          {activeOrder.customerEmail}
                        </a>
                      )}
                      <p className="text-[11px] font-mono text-[#52645B] pt-0.5">
                        Account ID: {activeOrder.userId.slice(0, 14)}
                      </p>
                    </div>
                    <div className="space-y-1.5">
                      <p className="text-xs font-semibold text-[#52645B] flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-[#156B3F]" />
                        Delivery Address &amp; Payment
                      </p>
                      <p className="text-xs text-[#11221A] leading-relaxed">
                        {activeOrder.deliveryAddress}
                        {activeOrder.deliveryLandmark ? ` (Near ${activeOrder.deliveryLandmark})` : ''}, {activeOrder.deliveryCity} — {activeOrder.deliveryPincode}
                      </p>
                      <p className="text-[11px] font-mono text-[#52645B]">
                        GPS: {activeOrder.deliveryLat.toFixed(5)}, {activeOrder.deliveryLng.toFixed(5)}
                      </p>
                      <p className="text-xs text-[#11221A] pt-1">
                        Payment: <span className="font-semibold">{activeOrder.paymentMethod}</span> ·{' '}
                        <span className="font-semibold text-[#156B3F]">{activeOrder.paymentStatus}</span>
                        {activeOrder.paymentRef ? ` · Ref: ${activeOrder.paymentRef}` : ''}
                      </p>
                      {activeOrder.deliveredAt && (
                        <p className="text-[11px] text-[#156B3F] font-medium">
                          Delivered: {formatDateTime(activeOrder.deliveredAt)}
                        </p>
                      )}
                    </div>
                  </div>

                  {(activeOrder.deliveryNotes || activeOrder.rejectionReason) && (
                    <div className="space-y-2">
                      {activeOrder.deliveryNotes && (
                        <div className="rounded-lg bg-[#FEF9E6] border border-[#F0D97C] px-3.5 py-2.5 text-xs text-[#11221A]">
                          <strong className="font-semibold">Customer Delivery Note:</strong>{' '}
                          {activeOrder.deliveryNotes}
                        </div>
                      )}
                      {activeOrder.rejectionReason && (
                        <div className="rounded-lg bg-[#FEF3F2] border border-[#FECDCA] px-3.5 py-2.5 text-xs text-[#B42318]">
                          <strong className="font-semibold">Cancellation Reason:</strong>{' '}
                          {activeOrder.rejectionReason}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Status + Delivery Staff controls */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[#E0E7E2]">
                    <div>
                      <label className="block text-xs font-semibold text-[#52645B] mb-1">
                        Update Order Status
                      </label>
                      <select
                        value={activeOrder.status}
                        onChange={(e) => void handleUpdateOrderStatus(activeOrder, e.target.value as OrderStatus)}
                        className="w-full px-3 py-2 text-xs font-medium bg-white border border-[#E0E7E2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#156B3F]"
                      >
                        <option value="placed">Order placed</option>
                        <option value="confirmed">Order confirmed</option>
                        <option value="processing">Order processing</option>
                        <option value="ready">Ready for delivery</option>
                        <option value="out_for_delivery">Out for delivery</option>
                        <option value="delivered">Delivered</option>
                        <option value="cancelled">Cancelled</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#52645B] mb-1">
                        Assign Delivery Person
                      </label>
                      <select
                        value={activeOrder.deliveryStaffId || ''}
                        onChange={(e) => {
                          if (e.target.value) void handleAssignDelivery(activeOrder, e.target.value);
                        }}
                        className="w-full px-3 py-2 text-xs font-medium bg-white border border-[#E0E7E2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#156B3F]"
                      >
                        <option value="">Unassigned</option>
                        <option value={user.uid}>
                          {user.displayName || 'Owner'} (Self Delivery)
                        </option>
                        {staff
                          .filter((s) => s.active)
                          .map((s) => (
                            <option key={s.uid} value={s.uid}>
                              {s.name} ({s.phone})
                            </option>
                          ))}
                      </select>
                    </div>
                  </div>

                  {/* Map preview & navigation */}
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#52645B]">Delivery Location Map</span>
                      <div className="flex gap-2">
                        <a
                          href={buildGoogleMapsNavigateUrl(activeOrder.deliveryLat, activeOrder.deliveryLng)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#156B3F] text-white text-[11px] font-semibold hover:bg-[#0F5230]"
                        >
                          <Navigation className="w-3 h-3" />
                          Navigate
                        </a>
                        <a
                          href={buildWhatsAppOrderUrl(activeOrder)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-3 py-1 rounded-lg border border-[#E0E7E2] text-[#11221A] text-[11px] font-semibold hover:border-[#156B3F]"
                        >
                          WhatsApp Customer
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </div>
                    <OrderMapPreview
                      customerLat={activeOrder.deliveryLat}
                      customerLng={activeOrder.deliveryLng}
                      storeLat={storeSettings.storeLat}
                      storeLng={storeSettings.storeLng}
                      customerLabel={activeOrder.customerName}
                      heightClass="h-52"
                    />
                  </div>

                  {/* Itemized order breakdown */}
                  <div className="pt-3 border-t border-[#E0E7E2] space-y-3">
                    <p className="text-xs font-semibold text-[#52645B]">Ordered Products ({activeOrder.items.length})</p>
                    <div className="overflow-x-auto border border-[#E0E7E2] rounded-xl">
                      <table className="w-full text-left text-xs tabular-nums">
                        <thead className="bg-[#F8FAF8] text-[#52645B] border-b border-[#E0E7E2]">
                          <tr>
                            <th className="px-3 py-2 font-medium">Product</th>
                            <th className="px-3 py-2 font-medium">Pack</th>
                            <th className="px-3 py-2 font-medium text-right">Qty</th>
                            <th className="px-3 py-2 font-medium text-right">Unit</th>
                            <th className="px-3 py-2 font-medium text-right">Total</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E0E7E2]">
                          {activeOrder.items.map((item, idx) => (
                            <tr key={idx}>
                              <td className="px-3 py-2 font-medium text-[#11221A]">{item.name}</td>
                              <td className="px-3 py-2 text-[#52645B]">{item.weight}</td>
                              <td className="px-3 py-2 text-right">{item.quantity}</td>
                              <td className="px-3 py-2 text-right font-mono">{formatINR(item.unitPrice)}</td>
                              <td className="px-3 py-2 text-right font-mono font-semibold text-[#11221A]">
                                {formatINR(item.lineTotal)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <div className="space-y-1.5 text-xs tabular-nums pt-1">
                      <div className="flex justify-between text-[#52645B]">
                        <span>Subtotal</span>
                        <span className="font-mono text-[#11221A]">{formatINR(activeOrder.subtotal)}</span>
                      </div>
                      {activeOrder.discountAmount > 0 && (
                        <div className="flex justify-between text-[#156B3F]">
                          <span>Discount {activeOrder.couponCode ? `(${activeOrder.couponCode})` : ''}</span>
                          <span className="font-mono">-{formatINR(activeOrder.discountAmount)}</span>
                        </div>
                      )}
                      <div className="flex justify-between text-[#52645B]">
                        <span>Delivery Charge</span>
                        <span className="font-mono text-[#11221A]">
                          {activeOrder.deliveryCharge === 0 ? 'Free' : formatINR(activeOrder.deliveryCharge)}
                        </span>
                      </div>
                      <div className="pt-2 border-t border-[#E0E7E2] flex justify-between text-sm font-bold text-[#11221A]">
                        <span>Final Total</span>
                        <span className="font-mono">{formatINR(activeOrder.totalAmount)}</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Customers Directory Tab */}
      {tab === 'customers' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-[#11221A]">Customer Directory</h2>
              <p className="text-xs text-[#52645B]">
                Registered accounts and order history summaries ({customerDirectory.length} customers).
              </p>
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-[#52645B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={customerSearch}
                onChange={(e) => setCustomerSearch(e.target.value)}
                placeholder="Search name, phone, email, city..."
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-white border border-[#E0E7E2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#156B3F]"
                aria-label="Search customers"
              />
            </div>
          </div>

          {customerDirectory.length === 0 ? (
            <div className="bg-white border border-[#E0E7E2] rounded-xl p-10 text-center text-sm text-[#52645B]">
              No matching customers found yet.
            </div>
          ) : (
            <div className="bg-white border border-[#E0E7E2] rounded-xl overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#F8FAF8] border-b border-[#E0E7E2] text-xs text-[#52645B]">
                  <tr>
                    <th className="px-4 py-3 font-medium">Customer</th>
                    <th className="px-4 py-3 font-medium">Contact</th>
                    <th className="px-4 py-3 font-medium">Delivery Address</th>
                    <th className="px-4 py-3 font-medium text-right">Orders</th>
                    <th className="px-4 py-3 font-medium text-right">Total Spend</th>
                    <th className="px-4 py-3 font-medium text-right">Last Order</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E0E7E2]">
                  {customerDirectory.map((c) => (
                    <tr key={c.uid} className="hover:bg-[#F8FAF8] align-top">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#11221A]">{c.displayName}</p>
                        <p className="text-[11px] font-mono text-[#52645B]">{c.uid.slice(0, 12)}</p>
                      </td>
                      <td className="px-4 py-3 text-xs space-y-1">
                        {c.phone ? (
                          <a href={`tel:${c.phone}`} className="flex items-center gap-1 text-[#156B3F] font-medium hover:underline">
                            <Phone className="w-3 h-3" />
                            {c.phone}
                          </a>
                        ) : (
                          <span className="text-[#52645B]">No phone saved</span>
                        )}
                        {c.email && (
                          <a href={`mailto:${c.email}`} className="flex items-center gap-1 text-[#34463D] hover:underline break-all">
                            <Mail className="w-3 h-3 shrink-0 text-[#52645B]" />
                            {c.email}
                          </a>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#34463D] max-w-xs">
                        {c.address ? (
                          <span>
                            {c.address}
                            {c.city ? `, ${c.city}` : ''}
                            {c.pincode ? ` — ${c.pincode}` : ''}
                          </span>
                        ) : (
                          <span className="text-[#52645B]">Not set</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                        {c.orderCount}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-[#11221A] tabular-nums">
                        {formatINR(c.totalSpend)}
                      </td>
                      <td className="px-4 py-3 text-right text-xs text-[#52645B] whitespace-nowrap">
                        {c.lastOrderMs ? formatDateTime(new Date(c.lastOrderMs).toISOString()) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Products Tab */}
      {tab === 'products' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center gap-3">
            <p className="text-sm text-[#52645B]">
              Manage prices across all 4 weight tiers, inventory counts, and storefront highlights.
            </p>
            <button
              type="button"
              onClick={openNewProductModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#156B3F] text-white text-xs font-semibold hover:bg-[#0F5230] whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add Product
            </button>
          </div>

          <div className="bg-white border border-[#E0E7E2] rounded-xl overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F8FAF8] border-b border-[#E0E7E2] text-xs text-[#52645B]">
                <tr>
                  <th className="px-4 py-3 font-medium">Product</th>
                  <th className="px-4 py-3 font-medium">Category</th>
                  <th className="px-4 py-3 font-medium">250g Price</th>
                  <th className="px-4 py-3 font-medium">Stock</th>
                  <th className="px-4 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E0E7E2]">
                {products.map((product) => {
                  const v250 = product.variants.find((v) => v.weight === '250g') || product.variants[0];
                  return (
                    <tr key={product.id} className="hover:bg-[#F8FAF8]">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <SpiceArtwork
                            imageUrl={product.imageUrl}
                            visualType={product.visualType}
                            accentColor={product.accentColor}
                            name={product.name}
                            className="w-11 h-11 rounded-lg border border-[#E0E7E2] shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="font-medium text-[#11221A] truncate">{product.name}</p>
                            <p className="text-[11px] text-[#52645B] truncate max-w-[200px]">
                              {product.subtitle || product.description}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-[#52645B]">{product.category}</td>
                      <td className="px-4 py-3 font-mono text-xs tabular-nums">
                        {formatINR(v250?.discountPrice ?? 0)}
                      </td>
                      <td className="px-4 py-3 text-xs tabular-nums">
                        <span className={product.inStock && product.stock > 0 ? 'text-[#156B3F]' : 'text-[#B42318]'}>
                          {product.inStock ? `${product.stock} packs` : 'Unavailable'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEditProductModal(product)}
                          className="p-1.5 text-[#52645B] hover:text-[#156B3F] cursor-pointer"
                          aria-label={`Edit ${product.name}`}
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteProduct(product.id)}
                          className="p-1.5 text-[#52645B] hover:text-[#B42318] ml-1 cursor-pointer"
                          aria-label={`Delete ${product.name}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Delivery Staff Tab */}
      {tab === 'staff' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form onSubmit={handleAddStaff} className="lg:col-span-5 bg-white border border-[#E0E7E2] rounded-xl p-6 space-y-4">
            <h2 className="font-display text-base font-semibold text-[#11221A] flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-[#156B3F]" />
              Add Delivery Staff
            </h2>
            <p className="text-xs text-[#52645B]">
              Leave UID blank to create a roster entry, or enter a signed-in user&apos;s Firebase UID so they can open the Deliveries panel directly.
            </p>
            <input
              type="text"
              value={sUid}
              onChange={(e) => setSUid(e.target.value)}
              placeholder="Firebase User UID (optional)"
              className="w-full px-3 py-2 text-sm border border-[#E0E7E2] rounded-lg"
            />
            <input
              type="text"
              required
              value={sName}
              onChange={(e) => setSName(e.target.value)}
              placeholder="Full Name"
              className="w-full px-3 py-2 text-sm border border-[#E0E7E2] rounded-lg"
            />
            <input
              type="tel"
              required
              value={sPhone}
              onChange={(e) => setSPhone(e.target.value)}
              placeholder="Phone Number"
              className="w-full px-3 py-2 text-sm border border-[#E0E7E2] rounded-lg"
            />
            <input
              type="text"
              value={sVehicle}
              onChange={(e) => setSVehicle(e.target.value)}
              placeholder="Vehicle (e.g. Activa, EV Scooter)"
              className="w-full px-3 py-2 text-sm border border-[#E0E7E2] rounded-lg"
            />
            <button
              type="submit"
              className="w-full py-2.5 rounded-lg bg-[#156B3F] text-white text-sm font-semibold hover:bg-[#0F5230] cursor-pointer"
            >
              Save Staff Member
            </button>
          </form>

          <div className="lg:col-span-7 bg-white border border-[#E0E7E2] rounded-xl p-6 space-y-3">
            <h2 className="font-display text-base font-semibold text-[#11221A]">Active Delivery Roster</h2>
            <div className="divide-y divide-[#E0E7E2]">
              <div className="py-3 flex justify-between items-center text-sm">
                <div>
                  <p className="font-semibold text-[#11221A]">{user.displayName || 'Store Owner'} (You)</p>
                  <p className="text-xs text-[#52645B]">{storeSettings.storePhone} · Owner Self-Delivery</p>
                </div>
                <span className="text-xs font-medium text-[#156B3F]">Always available</span>
              </div>
              {staff.map((person) => (
                <div key={person.uid} className="py-3 flex justify-between items-center text-sm">
                  <div>
                    <p className="font-semibold text-[#11221A]">{person.name}</p>
                    <p className="text-xs text-[#52645B]">
                      {person.phone} · {person.vehicle || 'Two-wheeler'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteDoc(doc(db, 'staff', person.uid));
                      setStaff((prev) => prev.filter((s) => s.uid !== person.uid));
                    }}
                    className="p-1.5 text-[#52645B] hover:text-[#B42318] cursor-pointer"
                    aria-label={`Remove ${person.name}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Coupons Tab */}
      {tab === 'coupons' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form onSubmit={handleAddCoupon} className="lg:col-span-5 bg-white border border-[#E0E7E2] rounded-xl p-6 space-y-4">
            <h2 className="font-display text-base font-semibold text-[#11221A]">Create Discount Coupon</h2>
            <input
              type="text"
              required
              value={cCode}
              onChange={(e) => setCCode(e.target.value.toUpperCase())}
              placeholder="Coupon Code (e.g. FESTIVE15)"
              className="w-full px-3 py-2 text-sm border border-[#E0E7E2] rounded-lg font-mono"
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                value={cType}
                onChange={(e) => setCType(e.target.value as 'percent' | 'flat')}
                className="px-3 py-2 text-sm border border-[#E0E7E2] rounded-lg bg-white"
              >
                <option value="percent">Percent (%)</option>
                <option value="flat">Flat (₹)</option>
              </select>
              <input
                type="number"
                required
                value={cValue}
                onChange={(e) => setCValue(Number(e.target.value))}
                placeholder="Value"
                className="px-3 py-2 text-sm border border-[#E0E7E2] rounded-lg"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="number"
                value={cMinOrder}
                onChange={(e) => setCMinOrder(Number(e.target.value))}
                placeholder="Min Order ₹"
                className="px-3 py-2 text-sm border border-[#E0E7E2] rounded-lg"
              />
              <input
                type="number"
                value={cMaxDisc}
                onChange={(e) => setCMaxDisc(Number(e.target.value))}
                placeholder="Max Discount ₹"
                className="px-3 py-2 text-sm border border-[#E0E7E2] rounded-lg"
              />
            </div>
            <input
              type="text"
              value={cDesc}
              onChange={(e) => setCDesc(e.target.value)}
              placeholder="Short description"
              className="w-full px-3 py-2 text-sm border border-[#E0E7E2] rounded-lg"
            />
            <button
              type="submit"
              className="w-full py-2.5 rounded-lg bg-[#156B3F] text-white text-sm font-semibold hover:bg-[#0F5230] cursor-pointer"
            >
              Save Coupon
            </button>
          </form>

          <div className="lg:col-span-7 bg-white border border-[#E0E7E2] rounded-xl p-6 space-y-3">
            <h2 className="font-display text-base font-semibold text-[#11221A]">Active Coupons</h2>
            <div className="divide-y divide-[#E0E7E2]">
              {coupons.map((coupon) => (
                <div key={coupon.id} className="py-3 flex justify-between items-center gap-3">
                  <div>
                    <p className="font-mono text-sm font-bold text-[#156B3F]">{coupon.code}</p>
                    <p className="text-xs text-[#52645B]">{coupon.description}</p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteDoc(doc(db, 'coupons', coupon.id));
                      onRefreshCatalog();
                    }}
                    className="p-1.5 text-[#52645B] hover:text-[#B42318] cursor-pointer"
                    aria-label={`Delete ${coupon.code}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Product Modal */}
      {productModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="fixed inset-0 bg-[#11221A]/40" onClick={() => setProductModalOpen(false)} />
          <form
            onSubmit={handleSaveProduct}
            className="relative z-10 bg-white rounded-2xl border border-[#E0E7E2] w-full max-w-xl max-h-[90vh] overflow-y-auto p-6 space-y-4 animate-mm-pop-up"
          >
            <div className="flex justify-between items-center">
              <div>
                <h2 className="font-display text-lg font-semibold text-[#11221A]">
                  {editingProduct ? 'Edit Product' : 'Add New Product'}
                </h2>
                <p className="text-xs text-[#52645B]">
                  Upload a photo, set your price and description — it goes live immediately.
                </p>
              </div>
              <button type="button" onClick={() => setProductModalOpen(false)} className="cursor-pointer">
                <X className="w-5 h-5 text-[#52645B]" />
              </button>
            </div>

            {/* Direct Image Upload + URL Preview */}
            <div className="rounded-xl border border-[#E0E7E2] bg-[#F8FAF8] p-4 space-y-3">
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                <div className="w-24 h-24 rounded-xl border border-[#E0E7E2] bg-white overflow-hidden flex items-center justify-center shrink-0">
                  {pImageUrl && isSafeHttpOrLocalUrl(pImageUrl) ? (
                    <img
                      src={pImageUrl}
                      alt="Product preview"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <ImagePlus className="w-7 h-7 text-[#94A39B]" />
                  )}
                </div>
                <div className="flex-1 w-full space-y-2">
                  <p className="text-xs font-semibold text-[#11221A]">Product Image</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#156B3F] text-white text-xs font-semibold hover:bg-[#0F5230] cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{pImageBusy ? 'Processing...' : 'Upload Photo'}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/*"
                        onChange={(e) => void handleImageFileChange(e)}
                        className="hidden"
                      />
                    </label>
                    {pImageUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          setPImageUrl('');
                          setPImageError('');
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-[#E0E7E2] bg-white text-xs text-[#B42318] font-medium hover:bg-[#FEF3F2] cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  <input
                    type="url"
                    value={pImageUrl.startsWith('data:') ? '' : pImageUrl}
                    onChange={(e) => {
                      setPImageError('');
                      setPImageUrl(e.target.value);
                    }}
                    placeholder={
                      pImageUrl.startsWith('data:')
                        ? 'Uploaded photo ready (or paste an https:// link to replace)'
                        : 'Or paste image URL (https://...)'
                    }
                    className="w-full px-3 py-1.5 text-xs bg-white border border-[#E0E7E2] rounded-lg"
                  />
                  {pImageError && <p className="text-[11px] text-[#B42318]">{pImageError}</p>}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#52645B] mb-1">Product Name *</label>
                <input
                  required
                  type="text"
                  value={pName}
                  onChange={(e) => setPName(e.target.value)}
                  placeholder="e.g. Kashmiri Red Chilli Powder"
                  className="w-full px-3 py-2 text-sm border border-[#E0E7E2] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#52645B] mb-1">Quick Price (250g ₹) *</label>
                <div className="flex gap-1.5">
                  <input
                    type="number"
                    min={1}
                    value={pQuickPrice}
                    onChange={(e) => applyQuickPrice(e.target.value)}
                    placeholder="175"
                    className="w-full px-3 py-2 text-sm font-mono border border-[#156B3F]/50 rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={() => applyQuickPrice(pQuickPrice)}
                    className="px-2.5 py-2 rounded-lg border border-[#156B3F]/30 bg-[#E8F4ED] text-[#156B3F] text-[11px] font-semibold whitespace-nowrap cursor-pointer"
                  >
                    Fill All
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#52645B] mb-1">Category</label>
                <select
                  value={pCategory}
                  onChange={(e) => setPCategory(e.target.value as ProductCategory)}
                  className="w-full px-3 py-2 text-sm border border-[#E0E7E2] rounded-lg bg-white"
                >
                  <option value="Ground Spices">Ground Spices</option>
                  <option value="Whole Spices">Whole Spices</option>
                  <option value="Blended Masalas">Blended Masalas</option>
                  <option value="Masala Combos">Masala Combos</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#52645B] mb-1">Short Subtitle</label>
                <input
                  type="text"
                  value={pSubtitle}
                  onChange={(e) => setPSubtitle(e.target.value)}
                  placeholder="e.g. Vibrant Color · Mild Heat"
                  className="w-full px-3 py-2 text-sm border border-[#E0E7E2] rounded-lg"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#52645B] mb-1">Description *</label>
              <textarea
                rows={3}
                required
                value={pDesc}
                onChange={(e) => setPDesc(e.target.value)}
                placeholder="Write product description, freshness, ingredients, and uses..."
                className="w-full px-3 py-2 text-sm border border-[#E0E7E2] rounded-lg"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#52645B] mb-1">Origin</label>
                <input
                  type="text"
                  value={pOrigin}
                  onChange={(e) => setPOrigin(e.target.value)}
                  placeholder="e.g. Unjha, Gujarat"
                  className="w-full px-3 py-2 text-sm border border-[#E0E7E2] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#52645B] mb-1">Stock (packs)</label>
                <input
                  type="number"
                  min={0}
                  value={pStock}
                  onChange={(e) => setPStock(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-[#E0E7E2] rounded-lg"
                />
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-[#11221A]">
                All Weight Prices (MRP / Offer Price ₹)
              </p>
              <div className="grid grid-cols-2 gap-2">
                {pVariants.map((variant, idx) => (
                  <div key={variant.weight} className="flex items-center gap-1.5 text-xs">
                    <span className="w-11 font-mono font-semibold">{variant.weight}</span>
                    <input
                      type="number"
                      value={variant.price}
                      onChange={(e) => {
                        const next = [...pVariants];
                        next[idx] = { ...variant, price: Number(e.target.value) };
                        setPVariants(next);
                      }}
                      className="w-full px-2 py-1.5 border border-[#E0E7E2] rounded"
                      aria-label={`${variant.weight} MRP`}
                      title="MRP"
                    />
                    <input
                      type="number"
                      value={variant.discountPrice}
                      onChange={(e) => {
                        const next = [...pVariants];
                        next[idx] = { ...variant, discountPrice: Number(e.target.value) };
                        setPVariants(next);
                      }}
                      className="w-full px-2 py-1.5 border border-[#156B3F]/40 rounded"
                      aria-label={`${variant.weight} Offer`}
                      title="Offer Price"
                    />
                  </div>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs">
              <label className="inline-flex items-center gap-1.5">
                <input type="checkbox" checked={pInStock} onChange={(e) => setPInStock(e.target.checked)} className="accent-[#156B3F]" />
                Available
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input type="checkbox" checked={pBestSeller} onChange={(e) => setPBestSeller(e.target.checked)} className="accent-[#156B3F]" />
                Best Seller
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input type="checkbox" checked={pFeatured} onChange={(e) => setPFeatured(e.target.checked)} className="accent-[#156B3F]" />
                Featured
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input type="checkbox" checked={pOffer} onChange={(e) => setPOffer(e.target.checked)} className="accent-[#156B3F]" />
                Offer
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input type="checkbox" checked={pRecent} onChange={(e) => setPRecent(e.target.checked)} className="accent-[#156B3F]" />
                New
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setProductModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold rounded-lg border border-[#E0E7E2] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={pSaving || pImageBusy}
                className="px-5 py-2 text-xs font-semibold rounded-lg bg-[#156B3F] text-white hover:bg-[#0F5230] disabled:opacity-50 cursor-pointer"
              >
                {pSaving ? 'Saving...' : 'Save Product'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
