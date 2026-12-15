import apiClient, { type ApiResponse } from './api';

export interface CartItemResponse {
  id: number;
  productId: number;
  productName: string;
  variantId: number;
  sku?: string;
  color: string;
  size: string;
  quantity: number;
  price: number;
  totalPrice?: number;
  subtotal?: number;
  productThumbnail: string;
  stockQuantity?: number;
}

export interface CartResponse {
  id: number;
  userId?: number;
  items: CartItemResponse[];
  totalQuantity: number;
  totalPrice: number;
}

export const CartService = {
  getCart: async () => {
    const response = await apiClient.get<ApiResponse<CartResponse>>('/cart');
    return response.data as CartResponse;
  },

  addToCart: async (variantId: number, quantity: number = 1) => {
    const response = await apiClient.post<ApiResponse<CartItemResponse>>('/cart/items', {
      variantId,
      quantity
    });
    return response.data as CartItemResponse;
  },

  updateCartItem: async (itemId: number, quantity: number, variantId?: number) => {
    const response = await apiClient.put<ApiResponse<CartResponse>>(`/cart/items/${itemId}`, {
      quantity,
      ...(variantId != null ? { variantId } : {}),
    });
    return response.data as CartResponse;
  },

  removeCartItem: async (itemId: number) => {
    await apiClient.delete(`/cart/items/${itemId}`);
  },

  clearCart: async () => {
    await apiClient.delete('/cart/items');
  }
};
