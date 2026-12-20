import { addDoc, collection, deleteDoc, doc, getDocs, limit, orderBy, query, serverTimestamp } from 'firebase/firestore';
import { ArrowLeft, ShieldCheck, Star, Trash2, Truck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { formatDateTime, formatINR } from '../lib/format';
import type { Product, ProductReview, StoreSettings, WeightOption } from '../types';
import { SpiceArtwork } from './SpiceArtwork';

interface ProductDetailViewProps {
  product: Product;
  onBack: () => void;
  onAddToCart: (product: Product, weight: WeightOption, openCart?: boolean) => void;
  onBuyNow: (product: Product, weight: WeightOption) => void;
  user: { uid: string; displayName: string | null; email: string | null } | null;
  isAdmin: boolean;
  onRequestSignIn: () => void;
  storeSettings: StoreSettings;
}

export function ProductDetailView({
  product,
  onBack,
  onAddToCart,
  onBuyNow,
  user,
  isAdmin,
  onRequestSignIn,
  storeSettings,
}: ProductDetailViewProps) {
  const [selectedWeight, setSelectedWeight] = useState<WeightOption>(
    product.variants[1]?.weight || product.variants[0]?.weight || '250g'
  );
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [loadingReviews, setLoadingReviews] = useState(true);
  const [ratingInput, setRatingInput] = useState(5);
  const [commentInput, setCommentInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [reviewError, setReviewError] = useState('');

  const variant =
    product.variants.find((v) => v.weight === selectedWeight) || product.variants[0];

  const loadReviews = async () => {
    setLoadingReviews(true);
    const path = `products/${product.id}/reviews`;
    try {
      const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(25));
      const snap = await getDocs(q);
      setReviews(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ProductReview, 'id'>),
        }))
      );
    } catch (err) {
      // If product doc hasn't been seeded to Firestore yet, gracefully show empty reviews
      console.error('Could not load reviews:', err);
      setReviews([]);
    } finally {
      setLoadingReviews(false);
    }
  };

  useEffect(() => {
    void loadReviews();
  }, [product.id]);

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    setReviewError('');
    if (!user) {
      onRequestSignIn();
      return;
    }
    const cleanComment = commentInput.trim();
    if (cleanComment.length < 4) {
      setReviewError('Please write at least a short sentence about the spice quality.');
      return;
    }

    setSubmitting(true);
    const path = `products/${product.id}/reviews`;
    try {
      await addDoc(collection(db, path), {
        productId: product.id,
        userId: user.uid,
        userName: (user.displayName || user.email?.split('@')[0] || 'Customer').slice(0, 120),
        rating: ratingInput,
        comment: cleanComment.slice(0, 800),
        createdAt: serverTimestamp(),
      });
      setCommentInput('');
      setRatingInput(5);
      await loadReviews();
    } catch (err) {
      setReviewError('Could not post review right now. Make sure the product catalog is synced.');
      handleFirestoreError(err, OperationType.CREATE, path);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteReview = async (reviewId: string) => {
    const path = `products/${product.id}/reviews/${reviewId}`;
    try {
      await deleteDoc(doc(db, 'products', product.id, 'reviews', reviewId));
      setReviews((prev) => prev.filter((r) => r.id !== reviewId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  const computedAvg =
    reviews.length > 0
      ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length
      : product.ratingAvg;
  const computedCount = product.reviewCount + reviews.length;
  const savingsPct =
    variant && variant.price > variant.discountPrice
      ? Math.round(((variant.price - variant.discountPrice) / variant.price) * 100)
      : 0;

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

      {/* Contiguous Purchase Module */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
        <div className="lg:col-span-6 lg:sticky lg:top-24">
          <div className="aspect-[4/3] w-full rounded-2xl overflow-hidden border border-[#E0E7E2] bg-white">
            <SpiceArtwork
              imageUrl={product.imageUrl}
              visualType={product.visualType}
              accentColor={product.accentColor}
              name={product.name}
              className="w-full h-full"
            />
          </div>
        </div>

        <div className="lg:col-span-6 bg-white border border-[#E0E7E2] rounded-2xl p-6 sm:p-8 space-y-6">
          <div>
            <p className="text-xs text-[#52645B]">
              {product.category} <span aria-hidden="true">·</span> Origin: {product.origin}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#11221A] mt-2 tracking-tight">
              {product.name}
            </h1>
            <p className="text-sm text-[#52645B] mt-1">{product.subtitle}</p>
            <div className="mt-3 flex items-center gap-2 text-sm tabular-nums">
              <span className="inline-flex items-center gap-1 font-semibold text-[#11221A]">
                <Star className="w-4 h-4 fill-[#EAB308] text-[#EAB308]" />
                {computedAvg.toFixed(1)}
              </span>
              <span className="text-[#52645B]">({computedCount} customer ratings)</span>
            </div>
          </div>

          <p className="text-sm sm:text-base text-[#34463D] leading-relaxed">{product.description}</p>

          {/* Weight Picker */}
          <div>
            <label className="block text-xs font-semibold text-[#11221A] mb-2">
              Select Pack Size
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {product.variants.map((v) => {
                const active = v.weight === selectedWeight;
                return (
                  <button
                    key={v.weight}
                    type="button"
                    onClick={() => setSelectedWeight(v.weight)}
                    className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                      active
                        ? 'border-[#156B3F] bg-[#E8F4ED]'
                        : 'border-[#E0E7E2] bg-white hover:border-[#156B3F]/40'
                    }`}
                  >
                    <p className="text-sm font-semibold text-[#11221A]">{v.weight}</p>
                    <p className="font-mono text-xs text-[#156B3F] tabular-nums mt-0.5">
                      {formatINR(v.discountPrice)}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Price block */}
          <div className="pt-4 border-t border-[#E0E7E2] flex items-end justify-between gap-4">
            <div className="tabular-nums">
              <div className="flex items-baseline gap-2.5">
                <span className="font-mono text-3xl font-bold text-[#11221A]">
                  {formatINR(variant?.discountPrice ?? 0)}
                </span>
                {variant && variant.price > variant.discountPrice && (
                  <span className="font-mono text-base text-[#52645B] line-through">
                    {formatINR(variant.price)}
                  </span>
                )}
                {savingsPct > 0 && (
                  <span className="text-xs font-semibold bg-[#EAB308] text-[#1A1A0A] px-2 py-0.5 rounded">
                    Save {savingsPct}%
                  </span>
                )}
              </div>
              <p className="text-xs text-[#52645B] mt-1">Inclusive of all taxes · Pack of {selectedWeight}</p>
            </div>
            <span
              className={`text-xs font-medium ${
                product.inStock && product.stock > 0 ? 'text-[#156B3F]' : 'text-[#B42318]'
              }`}
            >
              {product.inStock && product.stock > 0 ? `${product.stock} packs available` : 'Out of stock'}
            </span>
          </div>

          {/* Action Buttons */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              disabled={!product.inStock || product.stock <= 0}
              onClick={() => onAddToCart(product, selectedWeight, true)}
              className="py-3.5 px-5 rounded-xl border border-[#156B3F] text-[#156B3F] text-sm font-semibold hover:bg-[#E8F4ED] disabled:opacity-45 transition-colors cursor-pointer"
            >
              Add to Cart
            </button>
            <button
              type="button"
              disabled={!product.inStock || product.stock <= 0}
              onClick={() => onBuyNow(product, selectedWeight)}
              className="py-3.5 px-5 rounded-xl bg-[#156B3F] text-white text-sm font-semibold hover:bg-[#0F5230] disabled:opacity-45 transition-colors cursor-pointer"
            >
              Buy Now
            </button>
          </div>

          {/* Delivery Info */}
          <div className="pt-4 border-t border-[#E0E7E2] grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-[#52645B]">
            <div className="flex items-start gap-2.5">
              <Truck className="w-4 h-4 text-[#156B3F] shrink-0 mt-0.5" />
              <span>
                Delivered in <strong className="text-[#11221A]">{storeSettings.estimatedMinutes}</strong>. Free over {formatINR(storeSettings.freeDeliveryThreshold)}.
              </span>
            </div>
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-[#156B3F] shrink-0 mt-0.5" />
              <span>Single-batch milled with zero artificial color or preservatives.</span>
            </div>
          </div>
        </div>
      </div>

      {/* Reviews & Ratings */}
      <section className="mt-14 pt-10 border-t border-[#E0E7E2] grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-5">
          <h2 className="font-display text-xl font-semibold text-[#11221A]">Customer Reviews</h2>
          <p className="text-sm text-[#52645B] mt-1">
            Share feedback on freshness, aroma, and grind quality.
          </p>

          <form
            onSubmit={handleSubmitReview}
            className="mt-5 bg-white border border-[#E0E7E2] rounded-xl p-5 space-y-4"
          >
            <div>
              <label className="block text-xs font-semibold text-[#11221A] mb-2">Your Rating</label>
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRatingInput(star)}
                    className="p-1 cursor-pointer"
                    aria-label={`Rate ${star} stars`}
                  >
                    <Star
                      className={`w-6 h-6 transition-colors ${
                        star <= ratingInput
                          ? 'fill-[#EAB308] text-[#EAB308]'
                          : 'text-[#C8D4CC]'
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label htmlFor="review-comment" className="block text-xs font-semibold text-[#11221A] mb-1.5">
                Review
              </label>
              <textarea
                id="review-comment"
                rows={3}
                value={commentInput}
                onChange={(e) => setCommentInput(e.target.value)}
                placeholder="How fresh was the aroma and color?"
                className="w-full px-3 py-2 text-sm border border-[#E0E7E2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#156B3F]"
              />
            </div>
            {reviewError && <p className="text-xs text-[#B42318]">{reviewError}</p>}
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 rounded-lg bg-[#156B3F] text-white text-sm font-semibold hover:bg-[#0F5230] disabled:opacity-50 transition-colors cursor-pointer"
            >
              {user ? (submitting ? 'Submitting...' : 'Submit Review') : 'Sign In to Write a Review'}
            </button>
          </form>
        </div>

        <div className="lg:col-span-7 space-y-4">
          {loadingReviews ? (
            <p className="text-sm text-[#52645B]">Loading reviews...</p>
          ) : reviews.length === 0 ? (
            <div className="bg-white border border-[#E0E7E2] rounded-xl p-8 text-center">
              <p className="text-sm font-medium text-[#11221A]">No written reviews yet</p>
              <p className="text-xs text-[#52645B] mt-1">
                Be the first customer to review {product.name}.
              </p>
            </div>
          ) : (
            reviews.map((review) => (
              <article key={review.id} className="bg-white border border-[#E0E7E2] rounded-xl p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-sm">
                      <span className="font-semibold text-[#11221A]">{review.userName}</span>
                      <span aria-hidden="true" className="text-[#52645B]">·</span>
                      <span className="text-xs text-[#52645B]">{formatDateTime(review.createdAt)}</span>
                    </div>
                    <div className="flex items-center gap-0.5 mt-1">
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Star
                          key={s}
                          className={`w-3.5 h-3.5 ${
                            s <= review.rating ? 'fill-[#EAB308] text-[#EAB308]' : 'text-[#D6E0D9]'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                  {(isAdmin || user?.uid === review.userId) && (
                    <button
                      type="button"
                      onClick={() => handleDeleteReview(review.id)}
                      className="p-1.5 text-[#52645B] hover:text-[#B42318] transition-colors cursor-pointer"
                      aria-label="Delete review"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <p className="text-sm text-[#34463D] mt-3 leading-relaxed">{review.comment}</p>
              </article>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
