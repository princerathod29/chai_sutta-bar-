'use client';

import { useState } from 'react';
import { Coffee, CupSoda, Flame, Utensils } from 'lucide-react';

interface MenuItemThumbnailProps {
  name: string;
  category: string;
  imageUrl: string | null;
  isAvailable: boolean;
}

export function MenuItemThumbnail({
  name,
  category,
  imageUrl,
  isAvailable,
}: MenuItemThumbnailProps) {
  const [imgError, setImgError] = useState(false);

  if (imageUrl && !imgError) {
    return (
      <img
        src={imageUrl}
        alt={name}
        onError={() => setImgError(true)}
        className={`h-20 w-20 shrink-0 rounded-2xl object-cover border border-stone-200 ${
          !isAvailable ? 'grayscale opacity-60' : ''
        }`}
      />
    );
  }

  const normalized = category.toLowerCase();
  let Icon = Utensils;
  let bgClass = 'bg-amber-50 text-amber-700 border-amber-200/70';

  if (normalized.includes('chai') || normalized.includes('tea')) {
    Icon = Flame;
    bgClass = 'bg-orange-50 text-orange-700 border-orange-200/70';
  } else if (normalized.includes('coffee')) {
    Icon = Coffee;
    bgClass = 'bg-cafe-50 text-cafe-800 border-cafe-200/80';
  } else if (normalized.includes('cold') || normalized.includes('drink') || normalized.includes('beverage')) {
    Icon = CupSoda;
    bgClass = 'bg-sky-50 text-sky-700 border-sky-200/70';
  }

  return (
    <div
      className={`h-20 w-20 shrink-0 rounded-2xl border flex flex-col items-center justify-center gap-1 ${bgClass} ${
        !isAvailable ? 'grayscale opacity-60' : ''
      }`}
    >
      <Icon className="h-6 w-6" />
      <span className="text-[10px] font-semibold uppercase tracking-wider opacity-75">
        {category.split(' ')[0]}
      </span>
    </div>
  );
}
