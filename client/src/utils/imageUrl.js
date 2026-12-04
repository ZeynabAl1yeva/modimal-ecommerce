export function getImageUrl(path) {
    if (!path || typeof path !== 'string') return null;
    if (path.startsWith('http://') || path.startsWith('https://')) return path;
    if (!path.startsWith('/images/')) return path;
  
    const baseUrl = import.meta.env.VITE_IMAGE_URL || 'http://localhost:5000';
    return new URL(path, baseUrl).href;
  }