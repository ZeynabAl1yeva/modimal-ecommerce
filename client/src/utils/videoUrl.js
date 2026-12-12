export function getVideoUrl(path) {
  if (!path || typeof path !== 'string') return null;
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  if (!path.startsWith('/videos/') || !/\.mp4$/i.test(path)) return null;

  const rawBase =
    import.meta.env.VITE_MEDIA_URL ||
    import.meta.env.VITE_IMAGE_URL ||
    import.meta.env.VITE_API_URL ||
    'http://localhost:5000';
  const baseUrl = rawBase.replace(/\/api\/?$/, '');

  return new URL(path, baseUrl).href;
}

export function getProductVideos(product, activeVariant) {
  if (!product || typeof product !== 'object') return [];

  const variantVideos = Array.isArray(activeVariant?.videos) ? activeVariant.videos : [];
  const productVideos = Array.isArray(product.videos) ? product.videos : [];

  return [...new Set([...variantVideos, ...productVideos].filter(Boolean))];
}