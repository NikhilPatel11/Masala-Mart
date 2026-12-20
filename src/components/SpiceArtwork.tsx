import { useState } from 'react';
import type { ProductVisualType } from '../types';
import { isSafeHttpOrLocalUrl } from '../lib/format';

interface SpiceArtworkProps {
  imageUrl: string;
  visualType: ProductVisualType;
  accentColor: string;
  name: string;
  subtitle?: string;
  className?: string;
}

function BotanicalIllustration({ visualType, accentColor }: { visualType: ProductVisualType; accentColor: string }) {
  switch (visualType) {
    case 'botanical_cumin':
      return (
        <svg viewBox="0 0 240 180" className="w-full h-full" aria-hidden="true">
          <rect width="240" height="180" fill="#F4F2EC" />
          <ellipse cx="120" cy="128" rx="68" ry="12" fill="#E6E1D5" />
          <path d="M58 92c0 24 28 38 62 38s62-14 62-38H58z" fill="#FFFFFF" stroke="#DFDBD0" strokeWidth="1.5" />
          <ellipse cx="120" cy="92" rx="62" ry="14" fill="#E9DFCE" />
          <g fill={accentColor}>
            {Array.from({ length: 24 }).map((_, i) => {
              const x = 76 + ((i * 19) % 88);
              const y = 84 + ((i * 11) % 16);
              const rot = (i * 37) % 180;
              return (
                <ellipse
                  key={i}
                  cx={x}
                  cy={y}
                  rx="6.5"
                  ry="2.2"
                  transform={`rotate(${rot} ${x} ${y})`}
                  opacity={i % 3 === 0 ? 0.95 : 0.72}
                />
              );
            })}
          </g>
          <path d="M168 62l-26 24" stroke="#B69B56" strokeWidth="4" strokeLinecap="round" />
          <circle cx="171" cy="59" r="5" fill="#B69B56" />
        </svg>
      );
    case 'botanical_mustard':
      return (
        <svg viewBox="0 0 240 180" className="w-full h-full" aria-hidden="true">
          <rect width="240" height="180" fill="#F4F2EC" />
          <ellipse cx="120" cy="128" rx="68" ry="12" fill="#E5E1D6" />
          <path d="M58 92c0 24 28 38 62 38s62-14 62-38H58z" fill="#FFFFFF" stroke="#DFDBD0" strokeWidth="1.5" />
          <ellipse cx="120" cy="92" rx="62" ry="14" fill="#DDD4C3" />
          <g fill={accentColor}>
            {Array.from({ length: 34 }).map((_, i) => {
              const angle = i * 2.4;
              const r = 6 + (i % 5) * 9;
              const cx = 120 + Math.cos(angle) * r * 1.15;
              const cy = 91 + Math.sin(angle) * r * 0.25;
              return <circle key={i} cx={cx} cy={cy} r={i % 4 === 0 ? 3.5 : 2.8} opacity={0.85 + (i % 2) * 0.15} />;
            })}
          </g>
          <circle cx="72" cy="118" r="2.6" fill="#5A3928" />
          <circle cx="80" cy="122" r="2.8" fill={accentColor} />
          <circle cx="166" cy="119" r="2.5" fill={accentColor} />
        </svg>
      );
    case 'botanical_pepper':
      return (
        <svg viewBox="0 0 240 180" className="w-full h-full" aria-hidden="true">
          <rect width="240" height="180" fill="#F3F3EF" />
          <ellipse cx="120" cy="128" rx="68" ry="12" fill="#E1E1DA" />
          <path d="M58 92c0 24 28 38 62 38s62-14 62-38H58z" fill="#FFFFFF" stroke="#DCDCD5" strokeWidth="1.5" />
          <ellipse cx="120" cy="92" rx="62" ry="14" fill="#D8D8D2" />
          <g fill={accentColor}>
            {Array.from({ length: 24 }).map((_, i) => {
              const angle = i * 1.9;
              const r = 8 + (i % 4) * 11;
              const cx = 120 + Math.cos(angle) * r * 1.1;
              const cy = 91 + Math.sin(angle) * r * 0.25;
              return (
                <g key={i}>
                  <circle cx={cx} cy={cy} r="5.2" />
                  <circle cx={cx - 1.5} cy={cy - 1.5} r="1.4" fill="#5E6360" opacity="0.6" />
                </g>
              );
            })}
          </g>
          <circle cx="172" cy="121" r="5" fill={accentColor} />
          <circle cx="184" cy="115" r="4.5" fill="#3B3F3C" />
        </svg>
      );
    case 'botanical_cinnamon':
      return (
        <svg viewBox="0 0 240 180" className="w-full h-full" aria-hidden="true">
          <rect width="240" height="180" fill="#F5F2EC" />
          <ellipse cx="120" cy="132" rx="72" ry="12" fill="#E6E0D3" />
          <g transform="rotate(-14 120 96)">
            <rect x="46" y="78" width="142" height="22" rx="11" fill={accentColor} />
            <ellipse cx="46" cy="89" rx="7" ry="11" fill="#572D17" />
            <circle cx="46" cy="89" r="3.5" fill="#3B1D0E" />
            <path d="M58 84h118" stroke="#9B603F" strokeWidth="2" opacity="0.45" />
          </g>
          <g transform="rotate(8 128 112)">
            <rect x="64" y="102" width="128" height="20" rx="10" fill="#8C5130" />
            <ellipse cx="192" cy="112" rx="6.5" ry="10" fill="#5B2F18" />
            <circle cx="192" cy="112" r="3" fill="#3B1D0E" />
          </g>
          <path d="M74 60c12-10 24-10 34 0-12 6-24 6-34 0z" fill="#3D6B44" opacity="0.85" />
        </svg>
      );
    case 'botanical_cloves':
      return (
        <svg viewBox="0 0 240 180" className="w-full h-full" aria-hidden="true">
          <rect width="240" height="180" fill="#F5F2EE" />
          <ellipse cx="120" cy="128" rx="68" ry="12" fill="#E4DDD6" />
          <path d="M58 92c0 24 28 38 62 38s62-14 62-38H58z" fill="#FFFFFF" stroke="#DFDBD4" strokeWidth="1.5" />
          <ellipse cx="120" cy="92" rx="62" ry="14" fill="#E5DCD5" />
          {[
            [92, 86, -32],
            [110, 82, 18],
            [132, 85, -18],
            [148, 90, 42],
            [102, 95, 65],
            [126, 94, -55],
            [142, 82, 8],
            [86, 92, 22],
          ].map(([x, y, rot], idx) => (
            <g key={idx} transform={`translate(${x} ${y}) rotate(${rot})`}>
              <rect x="-2" y="0" width="4" height="18" rx="2" fill={accentColor} />
              <circle cx="0" cy="-2" r="4.5" fill="#683D2D" />
            </g>
          ))}
        </svg>
      );
    case 'botanical_cardamom':
      return (
        <svg viewBox="0 0 240 180" className="w-full h-full" aria-hidden="true">
          <rect width="240" height="180" fill="#F2F6F2" />
          <ellipse cx="120" cy="128" rx="68" ry="12" fill="#DDE6DE" />
          <path d="M58 92c0 24 28 38 62 38s62-14 62-38H58z" fill="#FFFFFF" stroke="#D8E2DA" strokeWidth="1.5" />
          <ellipse cx="120" cy="92" rx="62" ry="14" fill="#E0EAE1" />
          {[
            [92, 88, -22, '#6A9C5F'],
            [114, 82, 16, '#4D7E4A'],
            [134, 87, -14, '#79AA6B'],
            [148, 92, 28, '#558750'],
            [104, 95, 42, '#5F9357'],
            [126, 93, -38, '#467443'],
            [78, 91, 14, '#77A76A'],
          ].map(([x, y, rot, color], idx) => (
            <g key={idx} transform={`translate(${x} ${y}) rotate(${rot})`}>
              <ellipse cx="0" cy="0" rx="11" ry="6.5" fill={String(color)} />
              <path d="M-9 0h18" stroke="#365A34" strokeWidth="0.9" opacity="0.55" />
              <path d="M-8 -3c4-1 12-1 16 0" stroke="#9EC891" strokeWidth="0.8" opacity="0.6" fill="none" />
            </g>
          ))}
        </svg>
      );
    case 'botanical_kitchen_king':
    default:
      return (
        <svg viewBox="0 0 240 180" className="w-full h-full" aria-hidden="true">
          <rect width="240" height="180" fill="#F6F3EB" />
          <ellipse cx="120" cy="128" rx="68" ry="12" fill="#E8E1CF" />
          <path d="M58 92c0 24 28 38 62 38s62-14 62-38H58z" fill="#FFFFFF" stroke="#E2DBD0" strokeWidth="1.5" />
          <path d="M68 92 Q120 42 172 92 Z" fill={accentColor} />
          <path d="M76 92 Q120 52 164 92 Z" fill="#C97926" opacity="0.65" />
          <circle cx="105" cy="79" r="1.8" fill="#FCE7A2" opacity="0.8" />
          <circle cx="126" cy="72" r="2" fill="#6F380E" opacity="0.45" />
          <circle cx="136" cy="83" r="1.5" fill="#FCE7A2" opacity="0.7" />
          <circle cx="118" cy="84" r="1.6" fill="#6F380E" opacity="0.45" />
          <path d="M50 116c12-10 26-8 34 2-12 6-26 6-34-2z" fill="#3D6B44" opacity="0.8" />
        </svg>
      );
  }
}

export function SpiceArtwork({
  imageUrl,
  visualType,
  accentColor,
  name,
  className = '',
}: SpiceArtworkProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const canShowPhoto = visualType === 'photo' && isSafeHttpOrLocalUrl(imageUrl) && !imgFailed;

  if (canShowPhoto) {
    return (
      <div className={`relative overflow-hidden bg-[#F3F2EE] ${className}`}>
        <img
          src={imageUrl}
          alt={name}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
        />
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden bg-[#F4F2EC] ${className}`}>
      <BotanicalIllustration visualType={visualType} accentColor={accentColor} />
    </div>
  );
}
