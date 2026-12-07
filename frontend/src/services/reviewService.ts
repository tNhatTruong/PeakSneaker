import apiClient, { type ApiResponse } from "./api";

export interface PaginatedResponse<T> {
  content: T[];
  pageable: unknown;
  last: boolean;
  totalPages: number;
  totalElements: number;
  size: number;
  number: number;
  first: boolean;
  numberOfElements: number;
  empty: boolean;
}

export interface ReviewResponse {
  id: number;
  userId: number;
  userName: string;
  productId?: number;
  productName?: string;
  rating: number;
  comment: string;
  isVerifiedPurchase?: boolean;
  status?: string;
  imageUrls?: string[];
  adminReply?: string | null;
  repliedBy?: string | null;
  repliedAt?: string | null;
  createdAt: string;
}

export interface ReviewStatsResponse {
  averageRating: number;
  totalReviews: number;
}

export interface ReviewRequest {
  productId: number;
  rating: number;
  comment?: string;
  imageUrls?: string[];
}

export const ReviewService = {
  getProductReviews: async (productId: number, page: number = 0, size: number = 10) => {
    const response = await apiClient.get<ApiResponse<PaginatedResponse<ReviewResponse>>>(`/reviews/product/${productId}`, {
      params: { page, size }
    });
    return response.data;
  },

  getProductReviewStats: async (productId: number) => {
    const response = await apiClient.get<ApiResponse<ReviewStatsResponse>>(`/reviews/product/${productId}/stats`);
    return response.data as ReviewStatsResponse;
  },

  addOrUpdateReview: async (data: ReviewRequest) => {
    const response = await apiClient.post<ApiResponse<ReviewResponse>>(`/reviews`, data);
    return response.data as ReviewResponse;
  },

  uploadReviewImages: async (files: File[]) => {
    const formData = new FormData();
    files.forEach((file) => formData.append("images", file));
    const response = await apiClient.post<ApiResponse<string[]>>(`/reviews/images`, formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return (response.data as string[]) || [];
  },

  getMyReview: async (productId: number) => {
    const response = await apiClient.get<ApiResponse<ReviewResponse>>(`/reviews/product/${productId}/me`);
    return response.data as ReviewResponse;
  },

  checkCanReview: async (productId: number) => {
    const response = await apiClient.get<ApiResponse<boolean>>(`/reviews/product/${productId}/can-review`);
    return response.data as boolean;
  },

  getAdminReviews: async (params?: { status?: string; page?: number; size?: number }) => {
    const response = await apiClient.get<ApiResponse<PaginatedResponse<ReviewResponse>>>(`/reviews/admin`, {
      params,
    });
    return response.data;
  },

  replyToReview: async (reviewId: number, reply: string) => {
    const response = await apiClient.patch<ApiResponse<ReviewResponse>>(`/reviews/admin/${reviewId}/reply`, {
      reply,
    });
    return response.data as ReviewResponse;
  },

  updateReviewStatusAdmin: async (reviewId: number, status: "APPROVED" | "HIDDEN" | "REJECTED") => {
    const response = await apiClient.patch<ApiResponse<ReviewResponse>>(`/reviews/admin/${reviewId}/status`, null, {
      params: { status },
    });
    return response.data as ReviewResponse;
  },
};
