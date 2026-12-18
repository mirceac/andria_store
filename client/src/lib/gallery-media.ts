import type { SelectProduct, SelectUser } from "@db/schema";
import { getPdfUrl } from "@/lib/pdf-worker";

// Hidden items never show in the gallery; private items only show to their owner (or admins for system items)
export function canViewInGallery(product: SelectProduct, user: SelectUser | null): boolean {
  if (product.hidden) return false;
  if (product.is_public !== false) return true;
  const isOwner = user && Number(product.user_id) === Number(user.id);
  return Boolean(isOwner || (user?.is_admin && product.user_id === null));
}

export type GalleryMediaKind = "image" | "pdf" | "video";

export type GalleryItem = {
  product: SelectProduct;
  kind: GalleryMediaKind;
  thumbUrl: string;
  fullUrl: string;
  // Private (portfolio) items are shown without the copyright watermark
  isPrivate: boolean;
  localFile?: File;
};

const looksLikePdf = (url: string) => {
  try {
    const parsed = new URL(url, window.location.origin);
    if (parsed.hostname === "firebasestorage.googleapis.com") {
      return /\.pdf$/i.test(decodeURIComponent(parsed.pathname));
    }
  } catch {
    // Keep the existing fallback for non-URL strings.
  }
  return /\.pdf(\?|$)/i.test(url) || url.includes("pdf") || url.includes("document");
};

const looksLikeVideo = (url: string) => {
  try {
    return /\.(mp4|m4v|webm|mov|ogv|ogg)$/i.test(new URL(url, window.location.origin).pathname);
  } catch {
    return /\.(mp4|m4v|webm|mov|ogv|ogg)(\?|$)/i.test(url);
  }
};

export function getStorageGalleryItem(product: SelectProduct): GalleryItem | null {
  const url = product.storage_url;
  if (!url) return null;
  const isPrivate = product.is_public === false;
  if (looksLikePdf(url)) {
    return { product, kind: "pdf", isPrivate, thumbUrl: url, fullUrl: url };
  }
  if (looksLikeVideo(url)) {
    return { product, kind: "video", isPrivate, thumbUrl: url, fullUrl: url };
  }
  const proxy = `/api/proxy/image?url=${encodeURIComponent(url)}`;
  return { product, kind: "image", isPrivate, thumbUrl: `${proxy}&thumbnail=1`, fullUrl: proxy };
}

// Same media priority used across the app: image file, image db, pdf file, pdf db, external url
export function getGalleryItem(product: SelectProduct): GalleryItem | null {
  const version = product.updated_at ? new Date(product.updated_at).getTime() : 0;
  const isPrivate = product.is_public === false;

  if (product.image_file || product.image_data) {
    const endpoint = `/api/products/${product.id}/img`;
    return {
      product,
      kind: "image",
      isPrivate,
      thumbUrl: `${endpoint}?thumbnail=1&v=${version}`,
      fullUrl: product.image_file ? `${product.image_file}?v=${version}` : `${endpoint}?v=${version}`,
    };
  }

  if (product.pdf_file || product.pdf_data) {
    const url = product.pdf_file ? `${product.pdf_file}?v=${version}` : `${getPdfUrl(product.id)}?v=${version}`;
    return { product, kind: "pdf", isPrivate, thumbUrl: url, fullUrl: url };
  }

  return getStorageGalleryItem(product);
}
