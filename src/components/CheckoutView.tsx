import { addDoc, collection, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { AlertTriangle, ArrowLeft, CheckCircle2, CreditCard, ExternalLink, MapPin, Truck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  buildWhatsAppOrderUrl,
  calculateCouponDiscount,
  checkDeliveryZone,
  DELIVERY_RADIUS_KM,
  formatINR,
  generateOrderNumber,
  KHOKHRA_CENTER,
} from '../lib/format';
import type { CartItem, Coupon, Order, StoreSettings, UserProfile } from '../types';
import { LocationPickerMap } from './LocationPickerMap';

interface CheckoutViewProps {
  items: CartItem[];
  appliedCoupon: Coupon | null;
  storeSettings: StoreSettings;
  user: { uid: string; displayName: string | null; email: string | null } | null;
  profile: UserProfile | null;
  onRequestSignIn: () => void;
  onBack: () => void;
  onOrderSuccess: (order: Order) => void;
  onClearCart: () => void;
  onViewOrders: () => void;
  initialPin?: { lat: number; lng: number };
}

export function CheckoutView({
  items,
  appliedCoupon,
  storeSettings,
  user,
  profile,
  onRequestSignIn,
  onBack,
  onOrderSuccess,
  onClearCart,
  onViewOrders,
  initialPin,
}: CheckoutViewProps) {
  const [customerName, setCustomerName] = useState(profile?.displayName || user?.displayName || '');
  const [customerPhone, setCustomerPhone] = useState(profile?.phone || '');
  const [address, setAddress] = useState(profile?.defaultAddress || '');
  const [landmark, setLandmark] = useState('');
  const [city, setCity] = useState(profile?.defaultCity || 'Ahmedabad');
  const [pincode, setPincode] = useState(profile?.defaultPincode || KHOKHRA_CENTER.pincode);
  const [lat, setLat] = useState(initialPin?.lat ?? profile?.defaultLat ?? KHOKHRA_CENTER.lat);
  const [lng, setLng] = useState(initialPin?.lng ?? profile?.defaultLng ?? KHOKHRA_CENTER.lng);
  const [saveAddress, setSaveAddress] = useState(true);
  const [paymentMethod, setPaymentMethod] = useState<'COD' | 'ONLINE'>('COD');
  const [deliveryNotes, setDeliveryNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);
  const [razorpayMode, setRazorpayMode] = useState<'live' | 'preview' | null>(null);

  useEffect(() => {
    if (profile) {
      if (!customerName) setCustomerName(profile.displayName || '');
      if (!customerPhone) setCustomerPhone(profile.phone || '');
      if (!address) setAddress(profile.defaultAddress || '');
      if (profile.defaultCity) setCity(profile.defaultCity);
      if (profile.defaultPincode) setPincode(profile.defaultPincode);
      if (typeof profile.defaultLat === 'number') setLat(profile.defaultLat);
      if (typeof profile.defaultLng === 'number') setLng(profile.defaultLng);
    } else if (user?.displayName && !customerName) {
      setCustomerName(user.displayName);
    }
  }, [profile, user]);

  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then((d: { razorpayConfigured?: boolean }) => {
        setRazorpayMode(d.razorpayConfigured ? 'live' : 'preview');
      })
      .catch(() => setRazorpayMode('preview'));
  }, []);

  const subtotal = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
  const discountAmount = calculateCouponDiscount(subtotal, appliedCoupon);
  const afterDiscount = Math.max(0, subtotal - discountAmount);
  const deliveryCharge = afterDiscount >= storeSettings.freeDeliveryThreshold || afterDiscount === 0 ? 0 : storeSettings.deliveryFee;
  const totalAmount = afterDiscount + deliveryCharge;
  const deliveryZone = checkDeliveryZone(lat, lng, KHOKHRA_CENTER.lat, KHOKHRA_CENTER.lng, DELIVERY_RADIUS_KM);

  if (confirmedOrder) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-12">
        <div className="bg-white border border-[#E0E7E2] rounded-2xl p-8 text-center space-y-5 animate-mm-pop-up">
          <div className="w-14 h-14 rounded-full bg-[#E8F4ED] text-[#156B3F] mx-auto flex items-center justify-center">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-bold text-[#11221A]">
              Order {confirmedOrder.orderNumber} Confirmed
            </h1>
            <p className="text-sm text-[#52645B] mt-1.5">
              Thank you, {confirmedOrder.customerName}. We have notified the store owner and will start preparing your fresh spices shortly.
            </p>
          </div>
          <div className="bg-[#F8FAF8] border border-[#E0E7E2] rounded-xl p-4 text-left text-sm space-y-2 tabular-nums">
            <div className="flex justify-between">
              <span className="text-[#52645B]">Payment method</span>
              <span className="font-medium text-[#11221A]">
                {confirmedOrder.paymentMethod === 'COD' ? 'Cash on Delivery' : 'Online Payment (Pending verification)'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#52645B]">Total amount</span>
              <span className="font-mono font-semibold text-[#11221A]">
                {formatINR(confirmedOrder.totalAmount)}
              </span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-[#52645B] shrink-0">Delivery to</span>
              <span className="text-[#11221A] text-right truncate">
                {confirmedOrder.deliveryAddress}, {confirmedOrder.deliveryCity}
              </span>
            </div>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
            <button
              type="button"
              onClick={onViewOrders}
              className="px-5 py-2.5 rounded-lg bg-[#156B3F] text-white text-sm font-semibold hover:bg-[#0F5230] transition-colors cursor-pointer"
            >
              Track My Order
            </button>
            <a
              href={buildWhatsAppOrderUrl(confirmedOrder, storeSettings.storePhone)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-lg border border-[#156B3F] text-[#156B3F] text-sm font-semibold hover:bg-[#E8F4ED] transition-colors"
            >
              WhatsApp Store Update
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <h1 className="font-display text-2xl font-bold text-[#11221A]">Your cart is empty</h1>
        <p className="text-sm text-[#52645B] mt-2">Add spices to your cart before proceeding to checkout.</p>
        <button
          type="button"
          onClick={onBack}
          className="mt-5 px-5 py-2.5 rounded-lg bg-[#156B3F] text-white text-sm font-semibold hover:bg-[#0F5230] cursor-pointer"
        >
          Return to Shop
        </button>
      </div>
    );
  }

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!user) {
      onRequestSignIn();
      return;
    }

    const cleanName = customerName.trim();
    const cleanPhone = customerPhone.trim();
    const cleanAddress = address.trim();
    const cleanCity = city.trim();
    const cleanPin = pincode.trim();

    if (cleanName.length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (!/^[+\d\s\-()]{8,20}$/.test(cleanPhone)) {
      setError('Please enter a valid contact phone number.');
      return;
    }
    if (cleanAddress.length < 6) {
      setError('Please enter your complete delivery address (house/flat, street, area).');
      return;
    }
    if (cleanCity.length < 2 || cleanPin.length < 4) {
      setError('Please enter a valid city and postal code.');
      return;
    }
    if (!deliveryZone.allowed) {
      setError(
        `Orders are only accepted within ${DELIVERY_RADIUS_KM} km of ${KHOKHRA_CENTER.name}. Your selected pin is ${deliveryZone.distanceKm.toFixed(2)} km away.`
      );
      return;
    }

    setSubmitting(true);
    try {
      const orderNumber = generateOrderNumber();
      let paymentRef = '';
      let paymentStatus: Order['paymentStatus'] = 'PENDING';

      if (paymentMethod === 'ONLINE') {
        const payRes = await fetch('/api/payments/create-order', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ amount: totalAmount, receipt: orderNumber }),
        });
        if (!payRes.ok) {
          throw new Error('Could not initiate online payment.');
        }
        const payData = (await payRes.json()) as { mode: string; orderId: string };
        const verifyRes = await fetch('/api/payments/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ razorpay_order_id: payData.orderId }),
        });
        const verifyData = (await verifyRes.json()) as { verified?: boolean; paymentRef?: string };
        if (verifyData.verified && verifyData.paymentRef) {
          paymentRef = verifyData.paymentRef;
          paymentStatus = 'PENDING_VERIFICATION';
        }
      }

      if (saveAddress) {
        try {
          await setDoc(
            doc(db, 'users', user.uid),
            {
              uid: user.uid,
              displayName: cleanName.slice(0, 120),
              email: (user.email || '').slice(0, 200),
              phone: cleanPhone.slice(0, 24),
              defaultAddress: cleanAddress.slice(0, 400),
              defaultCity: cleanCity.slice(0, 100),
              defaultPincode: cleanPin.slice(0, 16),
              defaultLat: lat,
              defaultLng: lng,
              createdAt: profile?.createdAt || serverTimestamp(),
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          );
        } catch (err) {
          console.error('Could not save default address:', err);
        }
      }

      const orderPayload = {
        orderNumber,
        userId: user.uid,
        customerName: cleanName.slice(0, 120),
        customerEmail: (user.email || '').slice(0, 200),
        customerPhone: cleanPhone.slice(0, 24),
        deliveryAddress: cleanAddress.slice(0, 400),
        deliveryLandmark: landmark.trim().slice(0, 200),
        deliveryCity: cleanCity.slice(0, 100),
        deliveryPincode: cleanPin.slice(0, 16),
        deliveryLat: lat,
        deliveryLng: lng,
        items: items.slice(0, 25).map((item) => ({
          productId: item.productId,
          name: item.name,
          weight: item.weight,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          lineTotal: item.unitPrice * item.quantity,
          imageUrl: item.imageUrl,
        })),
        subtotal,
        couponCode: appliedCoupon?.code || '',
        discountAmount,
        deliveryCharge,
        totalAmount,
        paymentMethod,
        paymentStatus,
        paymentRef: paymentRef.slice(0, 120),
        status: 'placed' as const,
        deliveryStaffId: '',
        deliveryStaffName: '',
        deliveryStaffPhone: '',
        deliveryNotes: deliveryNotes.trim().slice(0, 400),
        rejectionReason: '',
        deliveredAt: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      const orderDocRef = await addDoc(collection(db, 'orders'), orderPayload);

      // Push real-time notification to store owner
      await addDoc(collection(db, 'notifications'), {
        targetRole: 'admin',
        recipientUid: 'owner',
        senderUid: user.uid,
        orderId: orderDocRef.id,
        orderNumber,
        title: `New Order ${orderNumber}`,
        body: `${cleanName} placed a ${paymentMethod} order for ${formatINR(totalAmount)} (${items.length} item${items.length === 1 ? '' : 's'}).`,
        read: false,
        createdAt: serverTimestamp(),
      });

      const createdOrder: Order = {
        ...orderPayload,
        id: orderDocRef.id,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      setConfirmedOrder(createdOrder);
      onOrderSuccess(createdOrder);
      onClearCart();
    } catch (err) {
      setError('Unable to place your order right now. Please sign in and verify all fields.');
      handleFirestoreError(err, OperationType.CREATE, 'orders');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 text-sm font-medium text-[#52645B] hover:text-[#11221A] mb-6 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Spices
      </button>

      <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#11221A] mb-6">Checkout</h1>

      {!user && (
        <div className="mb-6 bg-[#FEF9E6] border border-[#F0D97C] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-sm text-[#11221A]">
            Please sign in with Google to place your order and track delivery updates.
          </p>
          <button
            type="button"
            onClick={onRequestSignIn}
            className="px-4 py-2 rounded-lg bg-[#156B3F] text-white text-xs font-semibold hover:bg-[#0F5230] whitespace-nowrap cursor-pointer"
          >
            Sign In to Continue
          </button>
        </div>
      )}

      <form onSubmit={handlePlaceOrder} className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 space-y-6">
          {/* Contact & Address */}
          <section className="bg-white border border-[#E0E7E2] rounded-2xl p-6 space-y-4">
            <h2 className="font-display text-lg font-semibold text-[#11221A]">
              1. Delivery Contact & Address
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="chk-name" className="block text-xs font-medium text-[#52645B] mb-1">
                  Full Name
                </label>
                <input
                  id="chk-name"
                  required
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E0E7E2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#156B3F]"
                />
              </div>
              <div>
                <label htmlFor="chk-phone" className="block text-xs font-medium text-[#52645B] mb-1">
                  Mobile Phone Number
                </label>
                <input
                  id="chk-phone"
                  required
                  type="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full px-3 py-2 text-sm border border-[#E0E7E2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#156B3F]"
                />
              </div>
            </div>
            <div>
              <label htmlFor="chk-address" className="block text-xs font-medium text-[#52645B] mb-1">
                Complete Street Address
              </label>
              <textarea
                id="chk-address"
                required
                rows={2}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Flat / House No., Building, Street, Area"
                className="w-full px-3 py-2 text-sm border border-[#E0E7E2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#156B3F]"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="chk-landmark" className="block text-xs font-medium text-[#52645B] mb-1">
                  Landmark (optional)
                </label>
                <input
                  id="chk-landmark"
                  type="text"
                  value={landmark}
                  onChange={(e) => setLandmark(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E0E7E2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#156B3F]"
                />
              </div>
              <div>
                <label htmlFor="chk-city" className="block text-xs font-medium text-[#52645B] mb-1">
                  City
                </label>
                <input
                  id="chk-city"
                  required
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E0E7E2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#156B3F]"
                />
              </div>
              <div>
                <label htmlFor="chk-pin" className="block text-xs font-medium text-[#52645B] mb-1">
                  PIN Code
                </label>
                <input
                  id="chk-pin"
                  required
                  type="text"
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E0E7E2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#156B3F]"
                />
              </div>
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-[#52645B] cursor-pointer">
              <input
                type="checkbox"
                checked={saveAddress}
                onChange={(e) => setSaveAddress(e.target.checked)}
                className="accent-[#156B3F]"
              />
              Save this address to my profile for faster future orders
            </label>
          </section>

          {/* Google Maps Delivery Pin */}
          <section className="bg-white border border-[#E0E7E2] rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-2">
              <MapPin className="w-4 h-4 text-[#156B3F]" />
              <h2 className="font-display text-lg font-semibold text-[#11221A]">
                2. Pin Exact Delivery Location
              </h2>
            </div>
            <LocationPickerMap
              lat={lat}
              lng={lng}
              onSelect={(loc) => {
                setLat(loc.lat);
                setLng(loc.lng);
                if (loc.address && !address) setAddress(loc.address);
                if (loc.city) setCity(loc.city);
                if (loc.pincode) setPincode(loc.pincode);
              }}
            />
          </section>

          {/* Payment Method */}
          <section className="bg-white border border-[#E0E7E2] rounded-2xl p-6 space-y-4">
            <h2 className="font-display text-lg font-semibold text-[#11221A]">
              3. Payment Method
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setPaymentMethod('COD')}
                className={`p-4 rounded-xl border text-left transition-colors cursor-pointer ${
                  paymentMethod === 'COD'
                    ? 'border-[#156B3F] bg-[#E8F4ED]'
                    : 'border-[#E0E7E2] hover:border-[#156B3F]/40'
                }`}
              >
                <div className="flex items-center gap-2 text-sm font-semibold text-[#11221A]">
                  <Truck className="w-4 h-4 text-[#156B3F]" />
                  Cash on Delivery
                </div>
                <p className="text-xs text-[#52645B] mt-1">
                  Pay in cash or UPI when your spices arrive at your door.
                </p>
              </button>
              <button
                type="button"
                onClick={() => setPaymentMethod('ONLINE')}
                className={`p-4 rounded-xl border text-left transition-colors cursor-pointer ${
                  paymentMethod === 'ONLINE'
                    ? 'border-[#156B3F] bg-[#E8F4ED]'
                    : 'border-[#E0E7E2] hover:border-[#156B3F]/40'
                }`}
              >
                <div className="flex items-center gap-2 text-sm font-semibold text-[#11221A]">
                  <CreditCard className="w-4 h-4 text-[#156B3F]" />
                  Online Payment (UPI / Card)
                </div>
                <p className="text-xs text-[#52645B] mt-1">
                  {razorpayMode === 'live'
                    ? 'Verified via Razorpay secure checkout.'
                    : 'Recorded with reference ID for owner confirmation (Razorpay keys optional).'}
                </p>
              </button>
            </div>
            <div>
              <label htmlFor="chk-notes" className="block text-xs font-medium text-[#52645B] mb-1">
                Delivery Instructions (optional)
              </label>
              <input
                id="chk-notes"
                type="text"
                value={deliveryNotes}
                onChange={(e) => setDeliveryNotes(e.target.value)}
                placeholder="Call on arrival, leave with security, etc."
                className="w-full px-3 py-2 text-sm border border-[#E0E7E2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#156B3F]"
              />
            </div>
          </section>
        </div>

        {/* Sticky Order Summary */}
        <aside className="lg:col-span-5 lg:sticky lg:top-24 bg-white border border-[#E0E7E2] rounded-2xl p-6 space-y-5">
          <h2 className="font-display text-lg font-semibold text-[#11221A]">Order Summary</h2>
          <div className="divide-y divide-[#E0E7E2] max-h-72 overflow-y-auto">
            {items.map((item) => (
              <div key={`${item.productId}-${item.weight}`} className="py-3 first:pt-0 flex justify-between gap-3 text-sm">
                <div className="min-w-0">
                  <p className="font-medium text-[#11221A] truncate">{item.name}</p>
                  <p className="text-xs text-[#52645B]">
                    {item.weight} × {item.quantity}
                  </p>
                </div>
                <span className="font-mono font-medium text-[#11221A] tabular-nums shrink-0">
                  {formatINR(item.unitPrice * item.quantity)}
                </span>
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-[#E0E7E2] space-y-2 text-sm tabular-nums">
            <div className="flex justify-between text-[#52645B]">
              <span>Subtotal</span>
              <span className="font-mono">{formatINR(subtotal)}</span>
            </div>
            {discountAmount > 0 && (
              <div className="flex justify-between text-[#156B3F]">
                <span>Discount ({appliedCoupon?.code})</span>
                <span className="font-mono">−{formatINR(discountAmount)}</span>
              </div>
            )}
            <div className="flex justify-between text-[#52645B]">
              <span>Delivery charge</span>
              <span className="font-mono">{deliveryCharge === 0 ? 'Free' : formatINR(deliveryCharge)}</span>
            </div>
            <div className="flex justify-between text-base font-bold text-[#11221A] pt-2 border-t border-[#E0E7E2]">
              <span>Total Payable</span>
              <span className="font-mono">{formatINR(totalAmount)}</span>
            </div>
          </div>

          {!deliveryZone.allowed && (
            <div className="rounded-xl bg-[#FEF3F2] border border-[#FECDCA] p-3.5 text-xs text-[#B42318] flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                <strong>Cannot place order outside {DELIVERY_RADIUS_KM} km zone.</strong> Your pin is{' '}
                {deliveryZone.distanceKm.toFixed(2)} km from {KHOKHRA_CENTER.name}. Please move your map pin closer to Khokhra to continue.
              </span>
            </div>
          )}

          {error && <p className="text-xs text-[#B42318]">{error}</p>}

          <button
            type="submit"
            disabled={submitting || !deliveryZone.allowed}
            className="w-full py-3.5 rounded-xl bg-[#156B3F] text-white text-sm font-semibold hover:bg-[#0F5230] disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            {!deliveryZone.allowed
              ? `Outside ${DELIVERY_RADIUS_KM} km Khokhra Delivery Zone`
              : submitting
              ? 'Placing Order...'
              : `Place Order · ${formatINR(totalAmount)}`}
          </button>
          <p className="text-[11px] text-[#52645B] text-center">
            Estimated delivery: {storeSettings.estimatedMinutes} within {DELIVERY_RADIUS_KM} km of {KHOKHRA_CENTER.name}.
          </p>
        </aside>
      </form>
    </div>
  );
}
