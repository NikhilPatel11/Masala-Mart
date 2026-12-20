import { Plus, Star } from 'lucide-react';
import { useState } from 'react';
import { formatINR } from '../lib/format';
import type { Product, WeightOption } from '../types';
import { SpiceArtwork } from './SpiceArtwork';

interface ProductCardProps {
  product: Product;
  onSelectProduct: (product: Product) => void;
  onAddToCart: (product: Product, weight: WeightOption, openCart?: boolean) => void;
  onBuyNow: (product: Product, weight: WeightOption) => void;
}

export function ProductCard({ product, onSelectProduct, onAddToCart, onBuyNow }: ProductCardProps) {
  const [selectedWeight, setSelectedWeight] = useState<WeightOption>(
    product.variants[1]?.weight || product.variants[0]?.weight || '250g'
  );

  const variant =
    product.variants.find((v) => v.weight === selectedWeight) || product.variants[0];

  const savingsPct =
    variant && variant.price > variant.discountPrice
      ? Math.round(((variant.price - variant.discountPrice) / variant.price) * 100)
      : 0;

  return (
    <article className="group bg-white border border-[#E0E7E2] rounded-xl overflow-hidden flex flex-col transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
      {/* Uniform 4:3 imagery */}
      <button
        type="button"
        onClick={() => onSelectProduct(product)}
        className="relative aspect-[4/3] w-full text-left overflow-hidden cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#156B3F]"
      >
        <SpiceArtwork
          imageUrl={product.imageUrl}
          visualType={product.visualType}
          accentColor={product.accentColor}
          name={product.name}
          className="h-full w-full"
        />
        {savingsPct > 0 && (
          <span className="absolute top-3 left-3 bg-[#EAB308] text-[#1A1A0A] text-[11px] font-semibold px-2 py-0.5 rounded tabular-nums">
            {savingsPct}% off
          </span>
        )}
      </button>

      <div className="p-4 flex flex-col flex-1 gap-3">
        {/* Quiet unboxed metadata line */}
        <div className="flex items-center justify-between gap-2 text-xs text-[#52645B]">
          <span className="truncate">{product.category}</span>
          <span className="inline-flex items-center gap-1 shrink-0 tabular-nums font-medium text-[#11221A]">
            <Star className="w-3.5 h-3.5 fill-[#EAB308] text-[#EAB308]" />
            {product.ratingAvg.toFixed(1)}
          </span>
        </div>

        {/* Title & subtitle */}
        <div>
          <button
            type="button"
            onClick={() => onSelectProduct(product)}
            className="text-left font-display text-base font-semibold text-[#11221A] leading-snug hover:text-[#156B3F] transition-colors line-clamp-1 cursor-pointer"
          >
            {product.name}
          </button>
          <p className="text-xs text-[#52645B] mt-0.5 line-clamp-1">{product.subtitle}</p>
        </div>

        {/* Weight & price selector showing all 4 pack prices clearly */}
        <div className="grid grid-cols-4 gap-1 bg-[#F1F5F2] p-1 rounded-lg">
          {product.variants.map((v) => {
            const active = v.weight === selectedWeight;
            return (
              <button
                key={v.weight}
                type="button"
                onClick={() => setSelectedWeight(v.weight)}
                className={`py-1.5 px-0.5 rounded-md transition-colors whitespace-nowrap tabular-nums cursor-pointer flex flex-col items-center justify-center leading-tight border ${
                  active
                    ? 'bg-white text-[#11221A] border-[#156B3F]/40 shadow-sm'
                    : 'border-transparent text-[#52645B] hover:text-[#11221A]'
                }`}
              >
                <span className="text-[11px] font-semibold">{v.weight}</span>
                <span className={`font-mono text-[10px] mt-0.5 ${active ? 'text-[#156B3F] font-bold' : 'text-[#34463D]'}`}>
                  {formatINR(v.discountPrice)}
                </span>
              </button>
            );
          })}
        </div>

        {/* Price + Stock status + Actions pinned to baseline */}
        <div className="mt-auto pt-1 flex flex-col gap-2.5">
          <div className="flex items-baseline justify-between gap-2">
            <div className="flex items-baseline gap-2 tabular-nums">
              <span className="font-mono text-base font-semibold text-[#11221A]">
                {formatINR(variant?.discountPrice ?? 0)}
              </span>
              {variant && variant.price > variant.discountPrice && (
                <span className="font-mono text-xs text-[#52645B] line-through">
                  {formatINR(variant.price)}
                </span>
              )}
            </div>
            <span
              className={`text-xs ${
                product.inStock && product.stock > 0 ? 'text-[#156B3F]' : 'text-[#B42318]'
              }`}
            >
              {product.inStock && product.stock > 0 ? `${product.stock} in stock` : 'Out of stock'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={!product.inStock || product.stock <= 0}
              onClick={() => onAddToCart(product, selectedWeight, false)}
              className="inline-flex items-center justify-center gap-1 py-2 px-3 rounded-lg border border-[#156B3F] text-[#156B3F] text-xs font-semibold hover:bg-[#E8F4ED] disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add
            </button>
            <button
              type="button"
              disabled={!product.inStock || product.stock <= 0}
              onClick={() => onBuyNow(product, selectedWeight)}
              className="inline-flex items-center justify-center py-2 px-3 rounded-lg bg-[#156B3F] text-white text-xs font-semibold hover:bg-[#0F5230] disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap cursor-pointer"
            >
              Buy Now
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
