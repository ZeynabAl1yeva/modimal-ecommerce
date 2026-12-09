import { useState } from 'react';
import { getVideoUrl } from '../../utils/videoUrl';

const SafeVideo = ({
  path,
  poster,
  className = '',
  controls = true,
  autoPlay = false,
  muted = false,
  loop = false,
  ariaLabel = 'Product video',
}) => {
  const [failedPath, setFailedPath] = useState(null);
  const src = getVideoUrl(path);

  if (!src || failedPath === path) return null;

  return (
    <video
      src={src}
      poster={poster}
      className={className}
      controls={controls}
      autoPlay={autoPlay}
      muted={muted}
      loop={loop}
      playsInline
      preload="metadata"
      aria-label={ariaLabel}
      onError={() => setFailedPath(path)}
    />
  );
};

export default SafeVideo;