import type { Coupon, Order, OrderStatus } from '../types';

export function formatINR(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Math.round(safe));
}

export function formatDateTime(value: unknown): string {
  if (!value) return 'Just now';
  try {
    if (typeof value === 'string') {
      const d = new Date(value);
      if (!Number.isNaN(d.getTime())) {
        return d.toLocaleString('en-IN', {
          day: 'numeric',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
        });
      }
      return value;
    }
    if (typeof value === 'object' && value !== null && 'toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
      return (value as { toDate: () => Date }).toDate().toLocaleString('en-IN', {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      });
    }
    if (typeof value === 'object' && value !== null && 'seconds' in value) {
      const secs = Number((value as { seconds: number }).seconds);
      if (Number.isFinite(secs)) {
        return new Date(secs * 1000).toLocaleString('en-IN', {
          day: 'numeric',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
        });
      }
    }
  } catch {
    return '—';
  }
  return '—';
}

export function getTimestampMs(value: unknown): number {
  if (!value) return 0;
  if (typeof value === 'string') {
    const t = Date.parse(value);
    return Number.isNaN(t) ? 0 : t;
  }
  if (typeof value === 'object' && value !== null && 'toMillis' in value && typeof (value as { toMillis: () => number }).toMillis === 'function') {
    return (value as { toMillis: () => number }).toMillis();
  }
  if (typeof value === 'object' && value !== null && 'seconds' in value) {
    return Number((value as { seconds: number }).seconds) * 1000;
  }
  return 0;
}

export function calculateCouponDiscount(subtotal: number, coupon: Coupon | null): number {
  if (!coupon || !coupon.active) return 0;
  if (subtotal < coupon.minOrder) return 0;
  if (coupon.type === 'percent') {
    const raw = (subtotal * coupon.value) / 100;
    return Math.min(Math.round(raw), coupon.maxDiscount || Math.round(raw));
  }
  return Math.min(Math.round(coupon.value), subtotal);
}

export function getStatusLabel(status: OrderStatus): string {
  const labels: Record<OrderStatus, string> = {
    placed: 'Order placed',
    confirmed: 'Order confirmed',
    processing: 'Order processing',
    ready: 'Ready for delivery',
    out_for_delivery: 'Out for delivery',
    delivered: 'Delivered',
    cancelled: 'Cancelled',
  };
  return labels[status] || status;
}

export function getStatusTone(status: OrderStatus): string {
  switch (status) {
    case 'delivered':
      return 'text-[#156B3F] font-semibold';
    case 'cancelled':
      return 'text-[#B42318] font-semibold';
    case 'out_for_delivery':
      return 'text-[#9A6700] font-semibold';
    case 'confirmed':
    case 'processing':
    case 'ready':
      return 'text-[#115E59] font-medium';
    default:
      return 'text-[#52645B] font-medium';
  }
}

export function buildGoogleMapsNavigateUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${lat},${lng}`)}`;
}

export function buildWhatsAppOrderUrl(order: Order, phoneOverride?: string): string {
  const rawPhone = (phoneOverride || order.customerPhone || '').replace(/[^\d]/g, '');
  const phone = rawPhone.length === 10 ? `91${rawPhone}` : rawPhone;
  const text = `Hello ${order.customerName}, update for your MasalaMart order ${order.orderNumber}: Status is now "${getStatusLabel(order.status)}". Total: ${formatINR(order.totalAmount)}. Thank you for shopping fresh spices with us!`;
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}

export function isSafeHttpOrLocalUrl(url: string): boolean {
  if (!url) return false;
  if (url.startsWith('/src/') || url.startsWith('/assets/')) return true;
  if (/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(url)) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function generateOrderNumber(): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  const tag = Math.random().toString(36).slice(2, 4).toUpperCase();
  return `MM-${num}${tag}`;
}

export const KHOKHRA_CENTER = {
  name: 'Khokhra, Ahmedabad',
  lat: 23.00084,
  lng: 72.61863,
  pincode: '380008',
};

export const DELIVERY_RADIUS_KM = 2;

export function calculateDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371; // Earth radius in km
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function checkDeliveryZone(
  lat: number,
  lng: number,
  centerLat = KHOKHRA_CENTER.lat,
  centerLng = KHOKHRA_CENTER.lng,
  radiusKm = DELIVERY_RADIUS_KM
): { allowed: boolean; distanceKm: number } {
  const distanceKm = calculateDistanceKm(centerLat, centerLng, lat, lng);
  return {
    allowed: Number.isFinite(distanceKm) && distanceKm <= radiusKm,
    distanceKm,
  };
}
