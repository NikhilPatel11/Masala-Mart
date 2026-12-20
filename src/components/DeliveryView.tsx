import { addDoc, collection, doc, limit, onSnapshot, orderBy, query, serverTimestamp, updateDoc, where } from 'firebase/firestore';
import { CheckCircle2, MapPin, Navigation, Phone, Truck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { buildGoogleMapsNavigateUrl, formatDateTime, formatINR, getStatusLabel } from '../lib/format';
import type { Order, StoreSettings } from '../types';
import { OrderMapPreview } from './LocationPickerMap';

interface DeliveryViewProps {
  user: { uid: string; displayName: string | null; email: string | null };
  isAdmin: boolean;
  storeSettings: StoreSettings;
}

export function DeliveryView({ user, isAdmin, storeSettings }: DeliveryViewProps) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [noteByOrder, setNoteByOrder] = useState<Record<string, string>>({});

  useEffect(() => {
    setLoading(true);
    const q = isAdmin
      ? query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(50))
      : query(
          collection(db, 'orders'),
          where('deliveryStaffId', '==', user.uid),
          orderBy('createdAt', 'desc'),
          limit(50)
        );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) }))
          .filter((o) => o.status !== 'cancelled');
        setOrders(list);
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        handleFirestoreError(err, OperationType.LIST, 'orders');
      }
    );

    return unsub;
  }, [user.uid, isAdmin]);

  const updateDeliveryStatus = async (order: Order, nextStatus: 'out_for_delivery' | 'delivered') => {
    try {
      const note = (noteByOrder[order.id] ?? order.deliveryNotes ?? '').trim().slice(0, 400);
      await updateDoc(doc(db, 'orders', order.id), {
        status: nextStatus,
        deliveryNotes: note,
        deliveredAt: nextStatus === 'delivered' ? new Date().toISOString() : '',
        updatedAt: serverTimestamp(),
      });
      await addDoc(collection(db, 'notifications'), {
        targetRole: 'customer',
        recipientUid: order.userId,
        senderUid: user.uid,
        orderId: order.id,
        orderNumber: order.orderNumber,
        title: `Order ${order.orderNumber}: ${getStatusLabel(nextStatus)}`,
        body:
          nextStatus === 'delivered'
            ? 'Your fresh MasalaMart spices have been delivered. Enjoy cooking!'
            : 'Your delivery partner is on the way to your address.',
        read: false,
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
    }
  };

  const activeDeliveries = orders.filter((o) => o.status !== 'delivered');
  const completedDeliveries = orders.filter((o) => o.status === 'delivered');

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#11221A]">
          Delivery Console
        </h1>
        <p className="text-sm text-[#52645B] mt-1">
          {isAdmin
            ? 'Viewing all dispatchable and assigned orders (Owner self-delivery mode active).'
            : 'Assigned doorstep deliveries with live Google Maps navigation.'}
        </p>
      </div>

      {loading ? (
        <p className="text-sm text-[#52645B]">Loading assigned deliveries...</p>
      ) : activeDeliveries.length === 0 ? (
        <div className="bg-white border border-[#E0E7E2] rounded-2xl p-10 text-center">
          <Truck className="w-8 h-8 text-[#156B3F] mx-auto mb-3" />
          <h2 className="font-display text-lg font-semibold text-[#11221A]">No pending deliveries</h2>
          <p className="text-xs text-[#52645B] mt-1">
            Assigned orders will appear here with navigation and contact details.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {activeDeliveries.map((order) => (
            <article key={order.id} className="bg-white border border-[#E0E7E2] rounded-2xl p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-base font-bold text-[#11221A]">{order.orderNumber}</p>
                  <p className="text-xs text-[#52645B] mt-0.5">
                    {getStatusLabel(order.status)} · {order.paymentMethod === 'COD' ? `Collect ${formatINR(order.totalAmount)}` : 'Prepaid'}
                  </p>
                </div>
                <a
                  href={buildGoogleMapsNavigateUrl(order.deliveryLat, order.deliveryLng)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#156B3F] text-white text-xs font-semibold hover:bg-[#0F5230] shrink-0"
                >
                  <Navigation className="w-3.5 h-3.5" />
                  Open Navigation
                </a>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-lg bg-[#F8FAF8] border border-[#E0E7E2] space-y-1">
                  <p className="font-semibold text-[#11221A]">{order.customerName}</p>
                  <a
                    href={`tel:${order.customerPhone}`}
                    className="inline-flex items-center gap-1 text-[#156B3F] font-medium hover:underline"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    {order.customerPhone}
                  </a>
                </div>
                <div className="p-3 rounded-lg bg-[#F8FAF8] border border-[#E0E7E2] space-y-1">
                  <p className="font-semibold text-[#11221A] flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-[#156B3F]" />
                    Address
                  </p>
                  <p className="text-[#52645B] leading-snug">
                    {order.deliveryAddress}, {order.deliveryCity} — {order.deliveryPincode}
                  </p>
                </div>
              </div>

              <OrderMapPreview
                customerLat={order.deliveryLat}
                customerLng={order.deliveryLng}
                storeLat={storeSettings.storeLat}
                storeLng={storeSettings.storeLng}
                customerLabel={order.customerName}
                heightClass="h-44"
              />

              <input
                type="text"
                value={noteByOrder[order.id] ?? order.deliveryNotes ?? ''}
                onChange={(e) => setNoteByOrder((prev) => ({ ...prev, [order.id]: e.target.value }))}
                placeholder="Delivery note (e.g. Handed to family member)"
                className="w-full px-3 py-2 text-xs border border-[#E0E7E2] rounded-lg"
              />

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={order.status === 'out_for_delivery'}
                  onClick={() => void updateDeliveryStatus(order, 'out_for_delivery')}
                  className="py-2.5 rounded-lg border border-[#156B3F] text-[#156B3F] text-xs font-semibold hover:bg-[#E8F4ED] disabled:opacity-45 cursor-pointer"
                >
                  Out for Delivery
                </button>
                <button
                  type="button"
                  onClick={() => void updateDeliveryStatus(order, 'delivered')}
                  className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-lg bg-[#156B3F] text-white text-xs font-semibold hover:bg-[#0F5230] cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Mark Delivered
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {completedDeliveries.length > 0 && (
        <section className="pt-6 border-t border-[#E0E7E2] space-y-3">
          <h2 className="font-display text-lg font-semibold text-[#11221A]">
            Completed Deliveries ({completedDeliveries.length})
          </h2>
          <div className="bg-white border border-[#E0E7E2] rounded-xl divide-y divide-[#E0E7E2]">
            {completedDeliveries.slice(0, 12).map((order) => (
              <div key={order.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                <div>
                  <span className="font-mono font-semibold text-[#11221A]">{order.orderNumber}</span>
                  <span className="text-[#52645B] ml-2">{order.customerName}</span>
                </div>
                <span className="text-[#156B3F]">
                  Delivered {formatDateTime(order.deliveredAt || order.updatedAt)}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
