import apiClient, { type ApiResponse } from './api';

export type ContactStatusType = 'PENDING' | 'IN_PROGRESS' | 'REPLIED' | 'RESOLVED' | 'CLOSED';

export interface ContactPayload {
  fullName: string;
  email: string;
  phoneNumber?: string;
  subject: string;
  message: string;
}

export interface ContactResponse {
  id: number;
  fullName: string;
  email: string;
  phoneNumber: string | null;
  subject: string;
  message: string;
  status: ContactStatusType;
  createdAt: string;
}

export interface SpringPage<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  size: number;
  number: number;
  first: boolean;
  last: boolean;
  empty: boolean;
}

export const ContactService = {
  submitContact: async (data: ContactPayload) => {
    const response = await apiClient.post<ApiResponse<ContactResponse>>('/contacts', data);
    return response.data as ContactResponse;
  },

  getAdminContacts: async (params?: { status?: ContactStatusType; page?: number; size?: number }) => {
    const response = await apiClient.get<ApiResponse<SpringPage<ContactResponse>>>('/admin/contacts', { params });
    return response.data as SpringPage<ContactResponse>;
  },

  updateStatus: async (id: number, status: ContactStatusType) => {
    const response = await apiClient.patch<ApiResponse<ContactResponse>>(`/admin/contacts/${id}/status`, null, {
      params: { status },
    });
    return response.data as ContactResponse;
  },

  replyContact: async (id: number, message: string) => {
    const response = await apiClient.post<ApiResponse<ContactResponse>>(`/admin/contacts/${id}/reply`, { message });
    return response.data as ContactResponse;
  },
};

export default ContactService;
