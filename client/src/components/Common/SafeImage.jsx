import { useState } from 'react';
import { getImageUrl } from '../../utils/imageUrl';

const SafeImage = ({ path, fallback, alt = '', className = '' }) => {
  const [failed, setFailed] = useState(false);
  const src = !failed ? getImageUrl(path) : null;

  if (src) {
    return (
      <img
        src={src}
        alt={alt}
        className={className}
        onError={() => setFailed(true)}
      />
    );
  }

  if (fallback) {
    return <img src={fallback} alt={alt} className={className} />;
  }

  return <div className={className}>{alt || 'Şəkil yoxdur'}</div>;
};

export default SafeImage;