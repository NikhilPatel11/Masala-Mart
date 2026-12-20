import { Minus, Plus, ShoppingBag, Tag, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { calculateCouponDiscount, formatINR } from '../lib/format';
import type { CartItem, Coupon, StoreSettings } from '../types';
import { SpiceArtwork } from './SpiceArtwork';

interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
  items: CartItem[];
  coupons: Coupon[];
  appliedCoupon: Coupon | null;
  onApplyCoupon: (coupon: Coupon | null) => void;
  onUpdateQty: (productId: string, weight: CartItem['weight'], delta: number) => void;
  onRemoveItem: (productId: string, weight: CartItem['weight']) => void;
  storeSettings: StoreSettings;
  onProceedToCheckout: () => void;
}

export function CartDrawer({
  open,
  onClose,
  items,
  coupons,
  appliedCoupon,
  onApplyCoupon,
  onUpdateQty,
  onRemoveItem,
  storeSettings,
  onProceedToCheckout,
}: CartDrawerProps) {
  const [couponInput, setCouponInput] = useState('');
  const [couponError, setCouponError] = useState('');

  if (!open) return null;

  const subtotal = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
  const mrpTotal = items.reduce((sum, item) => sum + item.originalPrice * item.quantity, 0);
  const itemSavings = Math.max(0, mrpTotal - subtotal);
  const discountAmount = calculateCouponDiscount(subtotal, appliedCoupon);
  const afterDiscount = Math.max(0, subtotal - discountAmount);
  const freeDelivery = afterDiscount >= storeSettings.freeDeliveryThreshold || afterDiscount === 0;
  const deliveryCharge = freeDelivery ? 0 : storeSettings.deliveryFee;
  const finalTotal = afterDiscount + deliveryCharge;
  const remainingForFree = Math.max(0, storeSettings.freeDeliveryThreshold - afterDiscount);

  const handleApply = () => {
    setCouponError('');
    const code = couponInput.trim().toUpperCase();
    if (!code) return;
    const match = coupons.find((c) => c.active && c.code.toUpperCase() === code);
    if (!match) {
      setCouponError('Invalid or inactive coupon code.');
      return;
    }
    if (subtotal < match.minOrder) {
      setCouponError(`Minimum order ${formatINR(match.minOrder)} required for ${match.code}.`);
      return;
    }
    onApplyCoupon(match);
    setCouponInput('');
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Shopping cart">
      <div className="fixed inset-0 bg-[#11221A]/40 backdrop-blur-[1px] animate-mm-fade-in" onClick={onClose} />

      <aside className="relative z-10 w-full max-w-md bg-white h-full shadow-2xl flex flex-col animate-mm-slide-right">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E0E7E2] flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-[#156B3F]" />
            <h2 className="font-display text-lg font-semibold text-[#11221A]">Your Cart</h2>
            <span className="text-xs text-[#52645B] tabular-nums">
              {items.reduce((acc, i) => acc + i.quantity, 0)} items
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-[#52645B] hover:bg-[#F1F5F2] hover:text-[#11221A] transition-colors cursor-pointer"
            aria-label="Close cart"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Free delivery meter */}
        {items.length > 0 && (
          <div className="px-5 py-3 bg-[#E8F4ED] border-b border-[#D2E6DA]">
            <p className="text-xs font-medium text-[#11221A] mb-1.5">
              {freeDelivery
                ? 'Free doorstep delivery unlocked on this order.'
                : `Add ${formatINR(remainingForFree)} more for free delivery.`}
            </p>
            <div className="h-1.5 w-full bg-white rounded-full overflow-hidden">
              <div
                className="h-full bg-[#156B3F] transition-all duration-300"
                style={{
                  width: `${Math.min(100, (afterDiscount / Math.max(1, storeSettings.freeDeliveryThreshold)) * 100)}%`,
                }}
              />
            </div>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12">
              <div className="w-14 h-14 rounded-full bg-[#F1F5F2] flex items-center justify-center mb-4">
                <ShoppingBag className="w-6 h-6 text-[#52645B]" />
              </div>
              <h3 className="font-display text-base font-semibold text-[#11221A]">Your spice bag is empty</h3>
              <p className="text-sm text-[#52645B] mt-1 max-w-[260px]">
                Add fresh ground powders, whole spices, or a custom masala combo to get started.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-5 px-5 py-2.5 text-sm font-medium rounded-lg bg-[#156B3F] text-white hover:bg-[#0F5230] transition-colors cursor-pointer"
              >
                Browse Spices
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#E0E7E2]">
              {items.map((item) => (
                <div key={`${item.productId}-${item.weight}`} className="py-4 first:pt-0 flex gap-3.5">
                  <div className="w-20 h-16 rounded-lg overflow-hidden shrink-0 border border-[#E0E7E2]">
                    <SpiceArtwork
                      imageUrl={item.imageUrl}
                      visualType={item.visualType}
                      accentColor={item.accentColor}
                      name={item.name}
                      className="w-full h-full"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#11221A] truncate">{item.name}</p>
                        <p className="text-xs text-[#52645B]">{item.weight}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onRemoveItem(item.productId, item.weight)}
                        className="p-1 text-[#52645B] hover:text-[#B42318] transition-colors cursor-pointer"
                        aria-label={`Remove ${item.name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="mt-2.5 flex items-center justify-between gap-3">
                      <div className="inline-flex items-center border border-[#E0E7E2] rounded-lg overflow-hidden">
                        <button
                          type="button"
                          onClick={() => onUpdateQty(item.productId, item.weight, -1)}
                          className="p-1.5 text-[#11221A] hover:bg-[#F1F5F2] cursor-pointer"
                          aria-label="Decrease quantity"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="px-2.5 text-xs font-mono font-semibold tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => onUpdateQty(item.productId, item.weight, 1)}
                          className="p-1.5 text-[#11221A] hover:bg-[#F1F5F2] cursor-pointer"
                          aria-label="Increase quantity"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="text-right tabular-nums">
                        <span className="font-mono text-sm font-semibold text-[#11221A]">
                          {formatINR(item.unitPrice * item.quantity)}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              ))}

              {/* Coupon section */}
              <div className="pt-5">
                <div className="flex items-center gap-2 mb-2 text-xs font-medium text-[#11221A]">
                  <Tag className="w-3.5 h-3.5 text-[#156B3F]" />
                  <span>Apply Discount Coupon</span>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                    placeholder="Enter code (e.g. FRESH10)"
                    className="flex-1 px-3 py-2 text-sm border border-[#E0E7E2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#156B3F]"
                  />
                  <button
                    type="button"
                    onClick={handleApply}
                    className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#11221A] text-white hover:bg-[#156B3F] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Apply
                  </button>
                </div>
                {couponError && <p className="text-xs text-[#B42318] mt-1.5">{couponError}</p>}
                {appliedCoupon && (
                  <div className="mt-2 flex items-center justify-between text-xs text-[#156B3F] bg-[#E8F4ED] px-3 py-2 rounded-lg">
                    <span>
                      Applied <strong>{appliedCoupon.code}</strong> (−{formatINR(discountAmount)})
                    </span>
                    <button
                      type="button"
                      onClick={() => onApplyCoupon(null)}
                      className="underline font-medium cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                )}
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {coupons
                    .filter((c) => c.active)
                    .map((coupon) => (
                      <button
                        key={coupon.id}
                        type="button"
                        onClick={() => {
                          setCouponInput(coupon.code);
                          setCouponError('');
                          if (subtotal >= coupon.minOrder) {
                            onApplyCoupon(coupon);
                          } else {
                            setCouponError(
                              `Minimum order ${formatINR(coupon.minOrder)} required for ${coupon.code}.`
                            );
                          }
                        }}
                        className="text-[11px] font-mono px-2 py-1 rounded border border-dashed border-[#156B3F]/40 text-[#156B3F] hover:bg-[#E8F4ED] transition-colors cursor-pointer"
                      >
                        {coupon.code}
                      </button>
                    ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer bill summary */}
        {items.length > 0 && (
          <div className="px-5 py-4 border-t border-[#E0E7E2] bg-[#F8FAF8] space-y-3">
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-[#52645B] tabular-nums">
                <span>Subtotal</span>
                <span className="font-mono">{formatINR(subtotal)}</span>
              </div>
              {discountAmount > 0 && (
                <div className="flex justify-between text-[#156B3F] tabular-nums">
                  <span>Coupon ({appliedCoupon?.code})</span>
                  <span className="font-mono">−{formatINR(discountAmount)}</span>
                </div>
              )}
              <div className="flex justify-between text-[#52645B] tabular-nums">
                <span>Delivery charge</span>
                <span className="font-mono">
                  {deliveryCharge === 0 ? 'Free' : formatINR(deliveryCharge)}
                </span>
              </div>
              <div className="flex justify-between text-base font-semibold text-[#11221A] pt-2 border-t border-[#E0E7E2] tabular-nums">
                <span>Final amount</span>
                <span className="font-mono">{formatINR(finalTotal)}</span>
              </div>
              {itemSavings + discountAmount > 0 && (
                <p className="text-xs text-[#156B3F] font-medium">
                  You save {formatINR(itemSavings + discountAmount)} on this order.
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onProceedToCheckout}
              className="w-full py-3 rounded-lg bg-[#156B3F] text-white text-sm font-semibold hover:bg-[#0F5230] transition-colors cursor-pointer"
            >
              Proceed to Checkout · {formatINR(finalTotal)}
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
