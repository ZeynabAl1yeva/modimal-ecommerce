export function getVideoUrl(path) {
  if (!path || typeof path !== 'string') return null;
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  if (!path.startsWith('/videos/') || !/\.mp4$/i.test(path)) return null;

  const baseUrl =
    import.meta.env.VITE_MEDIA_URL ||
    import.meta.env.VITE_IMAGE_URL ||
    'http://localhost:5000';
  return new URL(path, baseUrl).href;
}

export function getProductVideos(item, activeColorSlug) {
  if (!item || typeof item !== 'object') return [];

  const directVideos = Array.isArray(item.videos) ? item.videos.filter(Boolean) : [];
  if (directVideos.length > 0) {
    return [...new Set(directVideos)];
  }

  if (activeColorSlug && Array.isArray(item.colorVariants)) {
    const matchedVariant = item.colorVariants.find((v) => v.slug === activeColorSlug);
    if (Array.isArray(matchedVariant?.videos) && matchedVariant.videos.length > 0) {
      return [...new Set(matchedVariant.videos.filter(Boolean))];
    }
  }

  return [];
}