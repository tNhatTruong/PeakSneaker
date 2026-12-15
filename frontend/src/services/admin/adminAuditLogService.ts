import apiClient from '../api';
import type { ApiResponse } from '../../types';

export interface AdminAuditLogPageResponse {
  items: AdminAuditLogItem[];
  totalElements: number;
  totalPages: number;
  currentPage?: number;
  pageSize?: number;
}

export interface AdminAuditLogItem {
  id: number;
  actorId?: number | null;
  actorEmail: string;
  actorName?: string | null;
  actorRole?: string | null;
  module: string;
  action: string;
  actionLabel: string;
  targetType?: string | null;
  targetId?: string | null;
  targetLabel?: string | null;
  status: 'SUCCESS' | 'FAILED' | string;
  httpStatus?: number | null;
  summary?: string | null;
  details?: string | null;
  errorMessage?: string | null;
  httpMethod?: string | null;
  requestPath?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  durationMs?: number | null;
  createdAt: string;
  formattedCreatedAt?: string | null;
}

export interface AdminAuditLogSummary {
  totalCount: number;
  successCount: number;
  failedCount: number;
  moduleCounts: Record<string, number>;
  actors: string[];
}

export interface AdminAuditLogQueryParams {
  search?: string;
  module?: string;
  actorEmail?: string;
  status?: string;
  startDate?: string;
  endDate?: string;
  page?: number;
  size?: number;
}

export const AdminAuditLogService = {
  getLogs: async (params: AdminAuditLogQueryParams): Promise<AdminAuditLogPageResponse> => {
    const res = await apiClient.get<ApiResponse<AdminAuditLogPageResponse>>('/admin/audit-logs', {
      params,
    });
    return res.data;
  },

  getSummary: async (): Promise<AdminAuditLogSummary> => {
    const res = await apiClient.get<ApiResponse<AdminAuditLogSummary>>('/admin/audit-logs/summary');
    return res.data;
  },
};
