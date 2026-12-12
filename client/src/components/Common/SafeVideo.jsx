import { useState } from 'react';
import { getVideoUrl } from '../../utils/videoUrl';

export default function SafeVideo({ src, poster, className = '' }) {
  const [failed, setFailed] = useState(false);
  const resolvedSrc = getVideoUrl(src);

  if (!resolvedSrc || failed) return null;

  return (
    <video
      src={resolvedSrc}
      poster={poster}
      className={className}
      controls
      playsInline
      preload="metadata"
      onError={() => setFailed(true)}
    />
  );
}