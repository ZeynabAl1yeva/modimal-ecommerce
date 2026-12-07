import { useEffect, useMemo, useState } from 'react';
import { getImageUrl } from '../../utils/imageUrl';

const SafeImage = ({ path, fallbacks = [], alt = '', className = '', onAllFailed }) => {
  const candidates = useMemo(() => {
    const raw = [path, ...(Array.isArray(fallbacks) ? fallbacks : [])].filter(Boolean);
    return [...new Set(raw)];
  }, [path, JSON.stringify(fallbacks)]);

  const [currentIndex, setCurrentIndex] = useState(0);

  useEffect(() => {
    setCurrentIndex(0);
  }, [candidates]);

  const activePath = candidates[currentIndex];
  const url = activePath ? getImageUrl(activePath) : '';

  useEffect(() => {
    if (!url && typeof onAllFailed === 'function') {
      onAllFailed();
    }
  }, [url, onAllFailed]);

  if (!url) {
    return (
      <div
        className={`safe-image-fallback ${className}`}
        aria-label={alt}
        style={{
          width: '100%',
          height: '100%',
          backgroundColor: '#F0F2EF',
        }}
      />
    );
  }

  return (
    <img
      key={url}
      src={url}
      alt={alt}
      className={className}
      loading="lazy"
      onError={() => setCurrentIndex((prev) => prev + 1)}
    />
  );
};

export default SafeImage;