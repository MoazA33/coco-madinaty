import { useEffect, useState } from 'react';
import { Utensils } from 'lucide-react';
import { isSafeImageUrl } from '../utils/menuLogic';

interface DishImageProps {
  src: string;
  alt: string;
  className?: string;
}

export function DishImage({ src, alt, className = '' }: DishImageProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const safeSrc = isSafeImageUrl(src) ? src : '';

  if (!safeSrc || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[#EFECE6] text-[#5E5B54] ${className}`}
        role="img"
        aria-label={alt}
      >
        <Utensils className="h-7 w-7 opacity-60" strokeWidth={1.5} />
        <span className="mt-2 px-4 text-center text-xs font-medium tracking-wide text-[#5E5B54]">
          {alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={safeSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
      loading="lazy"
    />
  );
}
