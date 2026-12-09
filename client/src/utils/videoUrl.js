export function getVideoUrl(path) {
    if (typeof path !== 'string' || !path) return null;
    try {
      const origin = new URL(
        import.meta.env.VITE_MEDIA_URL ||
          import.meta.env.VITE_IMAGE_URL ||
          'http://localhost:5000'
      );
      const url = new URL(path, origin);
      if (
        url.origin !== origin.origin ||
        !/^\/videos\/upload-[a-z0-9-]+\.mp4$/i.test(url.pathname)
      ) {
        return null;
      }
      return url.href;
    } catch {
      return null;
    }
  }