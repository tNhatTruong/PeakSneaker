import apiClient, { type ApiResponse } from './api';

export interface WishlistItem {
  id: number;
  productId: number;
  productName: string;
  productSlug: string;
  basePrice: number;
  price?: number;
  discountPercent?: number;
  brandName: string | null;
  primaryImageUrl: string | null;
  createdAt: string;
}

type WishlistListener = () => void;

let cachedProductIds: Set<number> | null = null;
let cachedToken: string | null = null;
let inFlightLoad: Promise<Set<number>> | null = null;
const listeners = new Set<WishlistListener>();

const notifyWishlistListeners = () => {
  listeners.forEach((listener) => listener());
};

const syncTokenGuard = () => {
  const currentToken = localStorage.getItem('token');
  if (currentToken !== cachedToken) {
    cachedToken = currentToken;
    cachedProductIds = currentToken ? null : new Set<number>();
    inFlightLoad = null;
  }
  return currentToken;
};

export const WishlistService = {
  getWishlist: async () => {
    const response = await apiClient.get<ApiResponse<WishlistItem[]>>('/wishlist');
    const list = (response.data as WishlistItem[]) || [];
    cachedToken = localStorage.getItem('token');
    cachedProductIds = new Set(list.map((item) => item.productId));
    notifyWishlistListeners();
    return list;
  },

  ensureLoadedIds: async (): Promise<Set<number>> => {
    const token = syncTokenGuard();
    if (!token) {
      return new Set<number>();
    }
    if (cachedProductIds !== null) {
      return cachedProductIds;
    }
    if (!inFlightLoad) {
      inFlightLoad = apiClient
        .get<ApiResponse<WishlistItem[]>>('/wishlist')
        .then((response) => {
          const list = (response.data as WishlistItem[]) || [];
          cachedProductIds = new Set(list.map((item) => item.productId));
          notifyWishlistListeners();
          return cachedProductIds;
        })
        .catch(() => {
          cachedProductIds = new Set<number>();
          return cachedProductIds;
        })
        .finally(() => {
          inFlightLoad = null;
        });
    }
    return inFlightLoad;
  },

  isCachedWishlisted: (productId: number): boolean => {
    syncTokenGuard();
    return cachedProductIds ? cachedProductIds.has(productId) : false;
  },

  subscribe: (listener: WishlistListener) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },

  clearCache: () => {
    cachedProductIds = new Set<number>();
    cachedToken = null;
    inFlightLoad = null;
    notifyWishlistListeners();
  },

  addToWishlist: async (productId: number) => {
    const response = await apiClient.post<ApiResponse<WishlistItem>>('/wishlist', { productId });
    syncTokenGuard();
    if (!cachedProductIds) cachedProductIds = new Set<number>();
    cachedProductIds.add(productId);
    notifyWishlistListeners();
    return response.data as WishlistItem;
  },

  removeFromWishlist: async (productId: number) => {
    await apiClient.delete(`/wishlist/${productId}`);
    syncTokenGuard();
    if (cachedProductIds) {
      cachedProductIds.delete(productId);
      notifyWishlistListeners();
    }
  },

  checkInWishlist: async (productId: number) => {
    const response = await apiClient.get<ApiResponse<boolean>>(`/wishlist/check/${productId}`);
    const exists = Boolean(response.data);
    syncTokenGuard();
    if (!cachedProductIds) cachedProductIds = new Set<number>();
    if (exists) cachedProductIds.add(productId);
    else cachedProductIds.delete(productId);
    notifyWishlistListeners();
    return exists;
  },
};

export default WishlistService;
