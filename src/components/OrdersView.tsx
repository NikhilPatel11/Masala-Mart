import { collection, doc, limit, onSnapshot, orderBy, query, serverTimestamp, updateDoc, where } from 'firebase/firestore';
import { Check, ExternalLink, MapPin, Package, Phone, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  buildWhatsAppOrderUrl,
  formatDateTime,
  formatINR,
  getStatusLabel,
  getStatusTone,
} from '../lib/format';
import { ORDER_STATUS_STEPS, type Order, type StoreSettings } from '../types';

interface OrdersViewProps {
  user: { uid: string; displayName: string | null; email: string | null } | null;
  onRequestSignIn: () => void;
  onShopNow: () => void;
  storeSettings: StoreSettings;
}

export function OrdersView({ user, onRequestSignIn, onShopNow, storeSettings }: OrdersViewProps) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  useEffect(() => {
    if (!user?.uid) {
      setOrders([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const q = query(
      collection(db, 'orders'),
      where('userId', '==', user.uid),
      orderBy('createdAt', 'desc'),
      limit(50)
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Order, 'id'>),
        }));
        setOrders(list);
        if (!selectedOrderId && list.length > 0) {
          setSelectedOrderId(list[0].id);
        }
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        handleFirestoreError(err, OperationType.LIST, 'orders');
      }
    );

    return unsub;
  }, [user?.uid]);

  const handleCancelOrder = async (order: Order) => {
    if (order.status !== 'placed') return;
    setCancellingId(order.id);
    try {
      await updateDoc(doc(db, 'orders', order.id), {
        status: 'cancelled',
        rejectionReason: 'Cancelled by customer before confirmation.',
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
    } finally {
      setCancellingId(null);
    }
  };

  if (!user) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center">
        <div className="w-14 h-14 rounded-full bg-[#E8F4ED] text-[#156B3F] mx-auto flex items-center justify-center mb-4">
          <Package className="w-7 h-7" />
        </div>
        <h1 className="font-display text-2xl font-bold text-[#11221A]">Sign in to track your orders</h1>
        <p className="text-sm text-[#52645B] mt-2">
          View real-time order progress, delivery details, and past spice orders.
        </p>
        <button
          type="button"
          onClick={onRequestSignIn}
          className="mt-6 px-6 py-2.5 rounded-lg bg-[#156B3F] text-white text-sm font-semibold hover:bg-[#0F5230] cursor-pointer"
        >
          Sign In with Google
        </button>
      </div>
    );
  }

  const activeOrder = orders.find((o) => o.id === selectedOrderId) || orders[0] || null;
  const activeStepIndex = activeOrder
    ? ORDER_STATUS_STEPS.findIndex((s) => s.key === activeOrder.status)
    : -1;

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8">
      <div className="mb-6">
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#11221A]">My Orders</h1>
        <p className="text-sm text-[#52645B] mt-1">
          Live status tracking synchronized directly with our kitchen and delivery team.
        </p>
      </div>

      {loading ? (
        <p className="text-sm text-[#52645B]">Loading your order history...</p>
      ) : orders.length === 0 ? (
        <div className="bg-white border border-[#E0E7E2] rounded-2xl p-10 text-center">
          <h2 className="font-display text-lg font-semibold text-[#11221A]">No orders placed yet</h2>
          <p className="text-sm text-[#52645B] mt-1">
            Order fresh Indian masalas and track every step right here.
          </p>
          <button
            type="button"
            onClick={onShopNow}
            className="mt-5 px-5 py-2.5 rounded-lg bg-[#156B3F] text-white text-sm font-semibold hover:bg-[#0F5230] cursor-pointer"
          >
            Start Shopping
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Order History List */}
          <div className="lg:col-span-5 space-y-3">
            {orders.map((order) => {
              const selected = activeOrder?.id === order.id;
              return (
                <button
                  key={order.id}
                  type="button"
                  onClick={() => setSelectedOrderId(order.id)}
                  className={`w-full text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[#E8F4ED] border-[#156B3F]'
                      : 'bg-white border-[#E0E7E2] hover:border-[#156B3F]/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-sm font-semibold text-[#11221A]">
                      {order.orderNumber}
                    </span>
                    <span className={`text-xs ${getStatusTone(order.status)}`}>
                      {getStatusLabel(order.status)}
                    </span>
                  </div>
                  <p className="text-xs text-[#52645B] mt-1">
                    {formatDateTime(order.createdAt)} · {order.items.length} item{order.items.length === 1 ? '' : 's'}
                  </p>
                  <div className="mt-2.5 flex items-center justify-between text-sm tabular-nums">
                    <span className="text-xs text-[#52645B]">
                      {order.paymentMethod === 'COD' ? 'Cash on Delivery' : 'Online Payment'}
                    </span>
                    <span className="font-mono font-semibold text-[#11221A]">
                      {formatINR(order.totalAmount)}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Active Order Tracking Details */}
          {activeOrder && (
            <div className="lg:col-span-7 bg-white border border-[#E0E7E2] rounded-2xl p-6 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E0E7E2]">
                <div>
                  <p className="text-xs text-[#52645B]">Tracking Order</p>
                  <h2 className="font-mono text-xl font-bold text-[#11221A]">
                    {activeOrder.orderNumber}
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href={buildWhatsAppOrderUrl(activeOrder, storeSettings.storePhone)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#156B3F] text-[#156B3F] hover:bg-[#E8F4ED]"
                  >
                    WhatsApp Support
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  {activeOrder.status === 'placed' && (
                    <button
                      type="button"
                      disabled={cancellingId === activeOrder.id}
                      onClick={() => void handleCancelOrder(activeOrder)}
                      className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#B42318]/40 text-[#B42318] hover:bg-[#FEF3F2] cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>

              {/* 6-Stage Tracking Timeline */}
              {activeOrder.status === 'cancelled' ? (
                <div className="p-4 rounded-xl bg-[#FEF3F2] border border-[#FECDCA] flex items-start gap-3">
                  <XCircle className="w-5 h-5 text-[#B42318] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-semibold text-[#B42318]">Order Cancelled</p>
                    <p className="text-xs text-[#52645B] mt-0.5">
                      {activeOrder.rejectionReason || 'This order was cancelled.'}
                    </p>
                  </div>
                </div>
              ) : (
                <ol className="space-y-4">
                  {ORDER_STATUS_STEPS.map((step, idx) => {
                    const completed = activeStepIndex >= idx;
                    const current = activeStepIndex === idx;
                    return (
                      <li key={step.key} className="flex items-start gap-3.5">
                        <div
                          className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 mt-0.5 text-xs font-semibold ${
                            completed
                              ? 'bg-[#156B3F] text-white'
                              : 'bg-[#F1F5F2] text-[#52645B] border border-[#E0E7E2]'
                          }`}
                        >
                          {completed ? <Check className="w-3.5 h-3.5" /> : idx + 1}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p
                            className={`text-sm ${
                              current
                                ? 'font-bold text-[#156B3F]'
                                : completed
                                ? 'font-semibold text-[#11221A]'
                                : 'text-[#52645B]'
                            }`}
                          >
                            {step.label}
                          </p>
                          <p className="text-xs text-[#52645B]">{step.description}</p>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              )}

              {/* Assigned Delivery Person */}
              {activeOrder.deliveryStaffName && (
                <div className="p-4 rounded-xl bg-[#F8FAF8] border border-[#E0E7E2] flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs text-[#52645B]">Delivery Partner</p>
                    <p className="text-sm font-semibold text-[#11221A]">
                      {activeOrder.deliveryStaffName}
                    </p>
                  </div>
                  {activeOrder.deliveryStaffPhone && (
                    <a
                      href={`tel:${activeOrder.deliveryStaffPhone}`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#E0E7E2] text-xs font-semibold text-[#11221A] hover:border-[#156B3F]"
                    >
                      <Phone className="w-3.5 h-3.5 text-[#156B3F]" />
                      {activeOrder.deliveryStaffPhone}
                    </a>
                  )}
                </div>
              )}

              {/* Delivery Address */}
              <div className="text-sm space-y-1">
                <p className="text-xs font-semibold text-[#52645B] flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#156B3F]" />
                  Delivery Address
                </p>
                <p className="text-[#11221A]">
                  {activeOrder.deliveryAddress}
                  {activeOrder.deliveryLandmark ? `, ${activeOrder.deliveryLandmark}` : ''}
                </p>
                <p className="text-xs text-[#52645B]">
                  {activeOrder.deliveryCity} — {activeOrder.deliveryPincode}
                </p>
              </div>

              {/* Ordered Items */}
              <div className="pt-4 border-t border-[#E0E7E2] space-y-2">
                <p className="text-xs font-semibold text-[#52645B]">Ordered Spices</p>
                {activeOrder.items.map((item, idx) => (
                  <div key={idx} className="flex justify-between text-sm tabular-nums">
                    <span className="text-[#11221A]">
                      {item.name} ({item.weight}) × {item.quantity}
                    </span>
                    <span className="font-mono font-medium text-[#11221A]">
                      {formatINR(item.lineTotal)}
                    </span>
                  </div>
                ))}
                <div className="pt-2 border-t border-[#E0E7E2] flex justify-between text-sm font-bold text-[#11221A] tabular-nums">
                  <span>Total ({activeOrder.paymentMethod})</span>
                  <span className="font-mono">{formatINR(activeOrder.totalAmount)}</span>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
