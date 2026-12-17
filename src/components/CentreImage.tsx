
import { useState, useEffect } from 'react';
import { Building2 } from 'lucide-react';

import governmentImage from '../assets/government-centre.jpg';
import healthcareImage from '../assets/healthcare-centre.jpg';
import bankingImage from '../assets/banking-centre.jpg';
import utilitiesImage from '../assets/utilities-centre.jpg';

interface CentreImageProps {
  src: string | null;
  alt: string;
  category: string;
  className?: string;
}

const categoryImages: Record<string, string> = {
  government: governmentImage,
  healthcare: healthcareImage,
  banking: bankingImage,
  utilities: utilitiesImage,
};

export function CentreImage({
  src,
  alt,
  category,
  className = '',
}: CentreImageProps) {
  const [useLocalImage, setUseLocalImage] = useState(!src);
  const [failed, setFailed] = useState(false);

  const categoryKey = category.trim().toLowerCase();
  const localImage = categoryImages[categoryKey];

  useEffect(() => {
    setUseLocalImage(!src);
    setFailed(false);
  }, [src, category]);

  const imageSrc = useLocalImage ? localImage : src;

  if (!imageSrc || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#E6EEF0] via-[#EEF2F5] to-[#DCE6E9] text-[#0F4C5C] ${className}`}
        aria-label={alt}
      >
        <Building2 className="h-7 w-7 opacity-70" />
        <span className="mt-2 text-xs font-semibold text-[#334155]">
          {category}
        </span>
      </div>
    );
  }

  return (
    <img
      src={imageSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => {
        if (!useLocalImage && localImage) {
          setUseLocalImage(true);
        } else {
          setFailed(true);
        }
      }}
      className={`object-cover ${className}`}
    />
  );
}
