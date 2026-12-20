export type ProductCategory =
  | 'Ground Spices'
  | 'Whole Spices'
  | 'Blended Masalas'
  | 'Masala Combos';

export type ProductVisualType =
  | 'photo'
  | 'botanical_mustard'
  | 'botanical_pepper'
  | 'botanical_cinnamon'
  | 'botanical_cloves'
  | 'botanical_cardamom'
  | 'botanical_kitchen_king'
  | 'botanical_cumin';

export type WeightOption = '100g' | '250g' | '500g' | '1kg';

export interface ProductVariant {
  weight: WeightOption;
  price: number;
  discountPrice: number;
}

export interface Product {
  id: string;
  name: string;
  subtitle: string;
  description: string;
  category: ProductCategory;
  origin: string;
  imageUrl: string;
  visualType: ProductVisualType;
  accentColor: string;
  variants: ProductVariant[];
  stock: number;
  inStock: boolean;
  isBestSeller: boolean;
  isFeatured: boolean;
  isSpecialOffer: boolean;
  isRecentlyAdded: boolean;
  ratingAvg: number;
  reviewCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProductReview {
  id: string;
  productId: string;
  userId: string;
  userName: string;
  rating: number;
  comment: string;
  createdAt?: unknown;
}

export interface CartItem {
  productId: string;
  name: string;
  subtitle: string;
  imageUrl: string;
  visualType: ProductVisualType;
  accentColor: string;
  weight: WeightOption;
  unitPrice: number;
  originalPrice: number;
  quantity: number;
}

export interface Coupon {
  id: string;
  code: string;
  type: 'percent' | 'flat';
  value: number;
  minOrder: number;
  maxDiscount: number;
  description: string;
  active: boolean;
}

export type OrderStatus =
  | 'placed'
  | 'confirmed'
  | 'processing'
  | 'ready'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled';

export interface OrderItem {
  productId: string;
  name: string;
  weight: WeightOption;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  imageUrl: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  deliveryAddress: string;
  deliveryLandmark: string;
  deliveryCity: string;
  deliveryPincode: string;
  deliveryLat: number;
  deliveryLng: number;
  items: OrderItem[];
  subtotal: number;
  couponCode: string;
  discountAmount: number;
  deliveryCharge: number;
  totalAmount: number;
  paymentMethod: 'COD' | 'ONLINE';
  paymentStatus: 'PENDING' | 'PENDING_VERIFICATION' | 'PAID' | 'REFUNDED';
  paymentRef: string;
  status: OrderStatus;
  deliveryStaffId: string;
  deliveryStaffName: string;
  deliveryStaffPhone: string;
  deliveryNotes: string;
  rejectionReason: string;
  deliveredAt: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  phone: string;
  defaultAddress: string;
  defaultCity: string;
  defaultPincode: string;
  defaultLat?: number;
  defaultLng?: number;
  fcmToken?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DeliveryStaff {
  id: string;
  uid: string;
  name: string;
  phone: string;
  email?: string;
  vehicle?: string;
  active: boolean;
  createdAt?: unknown;
}

export interface AppNotification {
  id: string;
  targetRole: 'admin' | 'customer' | 'delivery';
  recipientUid: string;
  senderUid: string;
  orderId: string;
  orderNumber: string;
  title: string;
  body: string;
  read: boolean;
  createdAt?: unknown;
}

export interface StoreSettings {
  storeName: string;
  storeAddress: string;
  storePhone: string;
  storeLat: number;
  storeLng: number;
  deliveryFee: number;
  freeDeliveryThreshold: number;
  estimatedMinutes: string;
}

export type AppView = 'shop' | 'product' | 'checkout' | 'orders' | 'admin' | 'delivery';

export const ORDER_STATUS_STEPS: { key: OrderStatus; label: string; description: string }[] = [
  { key: 'placed', label: 'Order placed', description: 'Waiting for owner confirmation' },
  { key: 'confirmed', label: 'Order confirmed', description: 'Order accepted by the store' },
  { key: 'processing', label: 'Order processing', description: 'Fresh spices being packed' },
  { key: 'ready', label: 'Ready for delivery', description: 'Packed and awaiting dispatch' },
  { key: 'out_for_delivery', label: 'Out for delivery', description: 'Delivery partner is on the way' },
  { key: 'delivered', label: 'Delivered', description: 'Handed over at your doorstep' },
];

export const ADMIN_EMAIL = 'neelp890460@gmail.com';
