import { useState } from "react";
import { ImagePlus } from "lucide-react";

// Reuse the existing media editor's empty-image icon for missing/broken thumbnails.
export function ProductThumbnail({
  src,
  name,
}: {
  src?: string;
  name: string;
}) {
  const [failedSource, setFailedSource] = useState<string | undefined>();
  return src && failedSource !== src ? (
    <img
      className="product-thumbnail"
      src={src}
      alt={name}
      loading="lazy"
      width={56}
      height={72}
      onError={() => setFailedSource(src)}
    />
  ) : (
    <span
      className="product-thumbnail product-thumbnail-placeholder"
      role="img"
      aria-label={"No image for " + name}
    >
      <ImagePlus size={21} aria-hidden="true" />
    </span>
  );
}
