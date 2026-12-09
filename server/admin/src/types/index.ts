export type User = {
  id?: string;
  _id?: string;
  name: string;
  email: string;
  role: "customer" | "admin";
  createdAt?: string;
};
export type Day = {
  videos?: string[];
  name: string;
  slug: string;
  image: string;
  headerImage: string;
};
export type Taxonomy = {
  videos?: string[];
  _id: string;
  name: string;
  slug: string;
  description: string;
  image?: string;
  headerImage?: string;
  items?: Day[];
  productsCount?: number;
};
export type Color = { name: string; hex: string };
export type ColorVariant = Color & {
  videos?: string[];
  slug: string;
  images: string[];
  productId?: string;
  productName?: string;
  productSlug?: string;
  price?: number;
  currency?: "USD";
  discountEnabled?: boolean;
  discountPercentage?: number;
  discountedPrice?: number | null;
  finalPrice?: number;
  discountAmount?: number;
};
export type Product = {
  videos?: string[];
  bundles?: Bundle[];
  _id: string;
  productGroupId?: string;
  groupSlug?: string;
  baseProductName?: string;
  colorCount?: number;
  groupStockQuantity?: number;
  groupInStock?: number;
  /** Deprecated legacy alias, present only on older or explicitly imported products. */
  id?: string;
  name: string;
  slug: string;
  description: string;
  subtitle?: string;
  price: number;
  discountEnabled?: boolean;
  discountPercentage?: number;
  discountedPrice?: number | null;
  finalPrice?: number;
  discountAmount?: number;
  currency: "USD";
  category: string;
  collections: string[];
  modiweekDays?: string[];
  images: string[];
  productImages?: string[];
  colorVariants?: ColorVariant[];
  defaultColor?: string;
  colors: string[];
  colorOptions?: Color[];
  sizes: string[];
  inStock: boolean;
  stockQuantity: number;
  /** Read-only legacy response value; never submitted by the admin form. */
  material?: string;
  careInstructions: string;
  fitting: string;
  productDetailsDescription?: string;
  productDetails: string[];
  shippingAndReturns: string;
  isBestSeller: boolean;
  isNew: boolean;
};
export type Bundle = {
  videos?: string[];
  _id: string;
  name: string;
  subtitle: string;
  slug: string;
  description: string;
  images: string[];
  price: number;
  currency: "USD";
  discountEnabled: boolean;
  discountPercentage: number;
  discountedPrice: number | null;
  finalPrice: number;
  discountAmount: number;
  individualOriginalPriceTotal: number;
  individualFinalPriceTotal: number;
  totalSavings: number;
  isActive: boolean;
  productCount: number;
  inStock: boolean;
  availableQuantity: number;
  products?: {
    productId: string;
    quantity: number;
    product: Pick<
      Product,
      | "_id"
      | "name"
      | "subtitle"
      | "slug"
      | "images"
      | "videos"
      | "colors"
      | "colorOptions"
      | "defaultColor"
      | "sizes"
      | "stockQuantity"
      | "inStock"
      | "price"
      | "currency"
      | "discountEnabled"
      | "discountPercentage"
      | "discountedPrice"
      | "finalPrice"
      | "discountAmount"
    > | null;
  }[];
};
export type Media = {
  previewUrl?: string;
  originalFilename?: string;
  mediaType?: "image" | "video";
  mimeType?: string;
  isPublished?: boolean;
  status?: "ready" | "deleting";
  duration?: number;
  width?: number;
  height?: number;
  codecs?: string[];
  id: string;
  filename: string;
  url: string;
  size: number;
  referenced?: boolean;
  createdAt?: string;
};
export type Pagination = {
  hasNextPage?: boolean;
  hasPrevPage?: boolean;
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};
export type Result<T> = { success: boolean; data: T; pagination?: Pagination };
export type Stats = {
  totalProducts: number;
  totalCategories: number;
  totalCollections: number;
  totalUsers: number;
  inStockProducts: number;
  outOfStockProducts: number;
  lowStockProducts: number;
  newProducts: number;
  bestSellerProducts: number;
  lowStockThreshold: number;
  categoryDistribution: { name: string; count: number }[];
  inventory: { name: string; count: number }[];
};
