import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  Boxes,
  CheckCircle2,
  Clock,
  ExternalLink,
  History,
  Loader2,
  RefreshCw,
  RotateCcw,
  Search,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import AdminPageHeader from '../../components/admin/AdminPageHeader';
import AdminStickyFilter from '../../components/admin/AdminStickyFilter';
import { AdminDatePresetBar } from '../../components/admin/AdminDateRangeFilter';
import AdminPagination from '../../components/admin/AdminPagination';
import { AdminDetailEmptyState, AdminDetailPanel } from '../../components/admin/AdminDetailPanel';
import { useDelayedLoading } from '../../hooks/useDelayedLoading';
import { getRoleDisplayName } from '../../services/authService';
import {
  AdminAuditLogService,
  type AdminAuditLogItem,
  type AdminAuditLogSummary,
} from '../../services/admin/adminAuditLogService';
import {
  AdminBatchesService,
  type AuditLogItem,
  type AuditLogSummary,
} from '../../services/admin/adminBatchesService';

type WorkspaceTab = 'admin_activity' | 'inventory_ledger';

interface AdminActivityFilters {
  module: string;
  actorEmail: string;
  status: string;
  startDate: string;
  endDate: string;
}

interface InventoryAuditFilters {
  categoryGroup: string;
  performedBy: string;
  startDate: string;
  endDate: string;
}

const EMPTY_ADMIN_FILTERS: AdminActivityFilters = {
  module: '',
  actorEmail: '',
  status: '',
  startDate: '',
  endDate: '',
};

const EMPTY_INVENTORY_FILTERS: InventoryAuditFilters = {
  categoryGroup: '',
  performedBy: '',
  startDate: '',
  endDate: '',
};

const MODULE_META: Record<string, { label: string; badgeClass: string }> = {
  ORDER: { label: 'Đơn hàng', badgeClass: 'bg-blue-50 text-blue-700 border-blue-200' },
  RETURN: { label: 'Đổi trả hàng', badgeClass: 'bg-purple-50 text-purple-700 border-purple-200' },
  PRODUCT: { label: 'Sản phẩm', badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  INVENTORY: { label: 'Tồn kho', badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  BATCH: { label: 'Lô hàng', badgeClass: 'bg-teal-50 text-teal-700 border-teal-200' },
  CATALOG: { label: 'Danh mục & Thương hiệu', badgeClass: 'bg-cyan-50 text-cyan-700 border-cyan-200' },
  VOUCHER: { label: 'Khuyến mãi', badgeClass: 'bg-rose-50 text-rose-700 border-rose-200' },
  CUSTOMER: { label: 'Khách hàng', badgeClass: 'bg-sky-50 text-sky-700 border-sky-200' },
  SUPPORT: { label: 'CSKH', badgeClass: 'bg-amber-50 text-amber-700 border-amber-200' },
  STAFF: { label: 'Nhân sự', badgeClass: 'bg-slate-100 text-slate-700 border-slate-300' },
  SYSTEM: { label: 'Hệ thống', badgeClass: 'bg-slate-100 text-slate-600 border-slate-200' },
};

const MODULE_OPTIONS = [
  { value: '', label: 'Tất cả phân hệ' },
  { value: 'ORDER', label: 'Đơn hàng' },
  { value: 'RETURN', label: 'Đổi trả hàng' },
  { value: 'PRODUCT', label: 'Sản phẩm' },
  { value: 'INVENTORY', label: 'Tồn kho' },
  { value: 'BATCH', label: 'Lô hàng' },
  { value: 'CATALOG', label: 'Danh mục & Thương hiệu' },
  { value: 'VOUCHER', label: 'Khuyến mãi' },
  { value: 'CUSTOMER', label: 'Khách hàng' },
  { value: 'SUPPORT', label: 'CSKH (Liên hệ & Đánh giá)' },
  { value: 'STAFF', label: 'Nhân sự' },
] as const;

const DETAIL_KEY_LABELS: Record<string, string> = {
  id: 'Mã bản ghi',
  status: 'Trạng thái',
  orderCode: 'Mã đơn hàng',
  batchCode: 'Mã lô hàng',
  sku: 'Mã SKU',
  code: 'Mã',
  name: 'Tên',
  description: 'Mô tả',
  fullName: 'Họ tên',
  email: 'Email',
  phone: 'Số điện thoại',
  role: 'Vai trò',
  isActive: 'Đang hoạt động',
  isDeleted: 'Đã ẩn',
  isQuarantined: 'Phong tỏa',
  isCombinable: 'Cộng dồn khuyến mãi',
  applicationScope: 'Phạm vi áp dụng',
  applicationChannel: 'Kênh áp dụng',
  quarantine: 'Phong tỏa',
  reason: 'Lý do',
  note: 'Ghi chú',
  type: 'Loại giao dịch',
  quantity: 'Số lượng',
  quantityImported: 'Số lượng nhập',
  quantityRemaining: 'Số lượng còn lại',
  unitCost: 'Đơn giá vốn',
  supplierName: 'Nhà cung cấp',
  poNumber: 'Số đơn mua hàng',
  invoiceNumber: 'Số hóa đơn VAT',
  paymentStatus: 'Thanh toán',
  paymentMethod: 'Phương thức thanh toán',
  threshold: 'Định mức cảnh báo',
  safetyStockThreshold: 'Định mức cảnh báo',
  stock: 'Tồn kho',
  discountType: 'Loại giảm giá',
  discountValue: 'Giá trị giảm',
  discountPercent: 'Mức giảm giá (%)',
  minOrderAmount: 'Đơn tối thiểu',
  maxDiscountAmount: 'Giảm tối đa',
  usageLimit: 'Tổng lượt dùng',
  perUserLimit: 'Lượt dùng mỗi khách',
  startAt: 'Bắt đầu',
  expireAt: 'Kết thúc',
  ghnOrderCode: 'Mã vận đơn GHN',
  refundAmount: 'Số tiền hoàn',
  reply: 'Nội dung phản hồi',
  replyMessage: 'Nội dung phản hồi',
  adminReply: 'Phản hồi quản trị',
  adminNote: 'Ghi chú quản trị',
  variantId: 'Mã biến thể',
  batchId: 'Mã lô chỉ định',
  visible: 'Hiển thị',
};

const formatVND = (amount?: number | null) =>
  amount != null ? amount.toLocaleString('vi-VN', { style: 'currency', currency: 'VND' }) : '—';

const getModuleMeta = (moduleCode?: string | null) => {
  const key = (moduleCode || 'SYSTEM').toUpperCase();
  return MODULE_META[key] || { label: key, badgeClass: 'bg-slate-100 text-slate-700 border-slate-200' };
};

const getTargetLink = (item: AdminAuditLogItem): { to: string; label: string } | null => {
  switch (item.module) {
    case 'ORDER':
      return {
        to: item.targetId ? `/admin/orders?query=${encodeURIComponent(item.targetId)}` : '/admin/orders',
        label: 'Mở trang Đơn hàng',
      };
    case 'RETURN':
      return { to: '/admin/returns', label: 'Mở trang Đổi trả' };
    case 'PRODUCT':
      return { to: '/admin/products', label: 'Mở trang Sản phẩm' };
    case 'INVENTORY':
      return { to: '/admin/inventory', label: 'Mở trang Tồn kho' };
    case 'BATCH':
      return {
        to: item.targetId ? `/admin/batches?search=${encodeURIComponent(item.targetId)}` : '/admin/batches',
        label: 'Mở trang Lô hàng',
      };
    case 'CATALOG':
      return {
        to: item.targetType === 'CATEGORY' ? '/admin/categories' : '/admin/brands',
        label: item.targetType === 'CATEGORY' ? 'Mở trang Danh mục' : 'Mở trang Thương hiệu',
      };
    case 'VOUCHER':
      return { to: '/admin/vouchers', label: 'Mở trang Khuyến mãi' };
    case 'CUSTOMER':
      return { to: '/admin/customers', label: 'Mở trang Khách hàng' };
    case 'SUPPORT':
      return {
        to: item.targetType === 'REVIEW' ? '/admin/customers?tab=reviews' : '/admin/customers?tab=contacts',
        label: item.targetType === 'REVIEW' ? 'Mở mục Đánh giá' : 'Mở mục Liên hệ hỗ trợ',
      };
    case 'STAFF':
      return { to: '/admin/staff', label: 'Mở trang Nhân sự' };
    default:
      return null;
  }
};

interface ParsedAuditDetails {
  params?: Record<string, unknown>;
  request?: Record<string, unknown>;
  result?: Record<string, unknown>;
}

const parseDetailsObject = (raw?: string | null): ParsedAuditDetails | null => {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    const obj = parsed as Record<string, unknown>;
    const out: ParsedAuditDetails = {};
    if (obj.params && typeof obj.params === 'object' && !Array.isArray(obj.params)) {
      out.params = obj.params as Record<string, unknown>;
    }
    if (obj.request && typeof obj.request === 'object' && !Array.isArray(obj.request)) {
      out.request = obj.request as Record<string, unknown>;
    }
    if (obj.result && typeof obj.result === 'object' && !Array.isArray(obj.result)) {
      out.result = obj.result as Record<string, unknown>;
    }
    return out.params || out.request || out.result ? out : null;
  } catch {
    return null;
  }
};

const DETAIL_VALUE_LABELS: Record<string, string> = {
  PERCENTAGE: 'Giảm theo phần trăm',
  FIXED_AMOUNT: 'Giảm số tiền cố định',
  ALL_PRODUCTS: 'Toàn bộ sản phẩm',
  WEB: 'Website',
  ACTIVE: 'Hoạt động',
  SUSPENDED: 'Tạm khóa',
  TERMINATED: 'Đã nghỉ',
  IMPORT: 'Nhập kho',
  EXPORT: 'Xuất kho',
  PAID: 'Đã thanh toán',
  UNPAID: 'Chưa thanh toán',
  PENDING: 'Chờ xử lý',
  CONFIRMED: 'Đã xác nhận',
  PROCESSING: 'Đang chuẩn bị hàng',
  SHIPPING: 'Đang giao hàng',
  DELIVERED: 'Đã giao hàng',
  COMPLETED: 'Hoàn thành',
  CANCELLED: 'Đã hủy',
  REQUESTED: 'Chờ duyệt',
  APPROVED: 'Đã duyệt',
  REJECTED: 'Từ chối',
  GOODS_RECEIVED: 'Đã nhận hàng hoàn',
  RETURN_REFUND: 'Trả hàng hoàn tiền',
  EXCHANGE: 'Đổi hàng',
  REPLIED: 'Đã phản hồi',
  CLOSED: 'Spam',
  VISIBLE: 'Hiển thị',
  HIDDEN: 'Đã ẩn',
  COD: 'Thanh toán khi nhận hàng',
  VNPAY: 'VNPay',
};

const ISO_DATETIME_REGEX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

const formatDetailValue = (key: string, val: unknown): string => {
  if (val === null || val === undefined || val === '') return '—';
  if (typeof val === 'boolean') return val ? 'Có' : 'Không';
  if (typeof val === 'number') return val.toLocaleString('vi-VN');
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (trimmed === 'true') return 'Có';
    if (trimmed === 'false') return 'Không';
    if (ISO_DATETIME_REGEX.test(trimmed)) {
      const parsed = new Date(trimmed);
      if (!Number.isNaN(parsed.getTime())) {
        return parsed.toLocaleString('vi-VN', {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        });
      }
    }
    if (key === 'role' || trimmed.startsWith('ROLE_')) {
      return getRoleDisplayName(trimmed);
    }
    const upper = trimmed.toUpperCase();
    if (DETAIL_VALUE_LABELS[upper]) {
      return DETAIL_VALUE_LABELS[upper];
    }
    return trimmed;
  }
  try {
    return JSON.stringify(val);
  } catch {
    return String(val);
  }
};

const getInventoryActionMetadata = (changeType?: string) => {
  const type = (changeType || '').toUpperCase();
  if (type === 'IMPORT' || type === 'RESTOCK_BATCH' || type === 'BATCH_IMPORT') {
    return {
      label: 'Nhập lô hàng',
      badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      icon: ArrowDownLeft,
    };
  }
  if (type === 'ORDER' || type === 'ORDER_RESERVE' || type === 'ORDER_DEDUCT' || type === 'SALE') {
    return {
      label: 'Xuất bán đơn hàng',
      badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
      icon: ArrowUpRight,
    };
  }
  if (type === 'RETURN' || type === 'RESTOCK' || type === 'CANCEL_RESTOCK') {
    return {
      label: 'Hoàn kho / Trả hàng',
      badgeClass: 'bg-purple-50 text-purple-700 border-purple-200',
      icon: RotateCcw,
    };
  }
  if (type === 'EXPORT' || type === 'QUARANTINE' || type === 'DEFECT') {
    return {
      label: 'Xuất hủy / Phong tỏa',
      badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
      icon: ArrowUpRight,
    };
  }
  return {
    label: 'Điều chỉnh kiểm kê',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    icon: RefreshCw,
  };
};

const formatDelta = (prev?: number | null, curr?: number | null) => {
  if (prev == null || curr == null) return null;
  const diff = curr - prev;
  if (diff > 0) return { text: `+${diff}`, className: 'text-emerald-600 font-black' };
  if (diff < 0) return { text: `${diff}`, className: 'text-rose-600 font-black' };
  return { text: '0', className: 'text-slate-400 font-bold' };
};

export default function AdminAuditLogsPage() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('admin_activity');

  // ── Tab 1: Hoạt động quản trị (admin_audit_logs) ──
  const [adminLogs, setAdminLogs] = useState<AdminAuditLogItem[]>([]);
  const [adminSummary, setAdminSummary] = useState<AdminAuditLogSummary>({
    totalCount: 0,
    successCount: 0,
    failedCount: 0,
    moduleCounts: {},
    actors: [],
  });
  const [adminLoading, setAdminLoading] = useState(true);
  const showAdminLoading = useDelayedLoading(adminLoading);
  const [adminSearch, setAdminSearch] = useState('');
  const [debouncedAdminSearch, setDebouncedAdminSearch] = useState('');
  const [adminDraftFilters, setAdminDraftFilters] = useState<AdminActivityFilters>(EMPTY_ADMIN_FILTERS);
  const [adminAppliedFilters, setAdminAppliedFilters] = useState<AdminActivityFilters>(EMPTY_ADMIN_FILTERS);
  const [adminPage, setAdminPage] = useState(0);
  const [adminPageSize] = useState(15);
  const [adminTotalPages, setAdminTotalPages] = useState(1);
  const [adminTotalElements, setAdminTotalElements] = useState(0);
  const [selectedAdminLog, setSelectedAdminLog] = useState<AdminAuditLogItem | null>(null);

  // ── Tab 2: Biến động tồn kho (inventory_audit_logs) ──
  const [invLogs, setInvLogs] = useState<AuditLogItem[]>([]);
  const [invSummary, setInvSummary] = useState<AuditLogSummary>({
    total: 0,
    importCount: 0,
    orderHoldCount: 0,
    restockCount: 0,
    adjustmentCount: 0,
    performers: [],
  });
  const [invLoading, setInvLoading] = useState(false);
  const showInvLoading = useDelayedLoading(invLoading);
  const [invSearch, setInvSearch] = useState('');
  const [debouncedInvSearch, setDebouncedInvSearch] = useState('');
  const [invDraftFilters, setInvDraftFilters] = useState<InventoryAuditFilters>(EMPTY_INVENTORY_FILTERS);
  const [invAppliedFilters, setInvAppliedFilters] = useState<InventoryAuditFilters>(EMPTY_INVENTORY_FILTERS);
  const [invPage, setInvPage] = useState(0);
  const [invPageSize] = useState(15);
  const [invTotalPages, setInvTotalPages] = useState(1);
  const [invTotalElements, setInvTotalElements] = useState(0);
  const [selectedInvLog, setSelectedInvLog] = useState<AuditLogItem | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedAdminSearch(adminSearch);
      setAdminPage(0);
    }, 300);
    return () => clearTimeout(timer);
  }, [adminSearch]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedInvSearch(invSearch);
      setInvPage(0);
    }, 300);
    return () => clearTimeout(timer);
  }, [invSearch]);

  // SD-19.16. Mở Nhật ký hoạt động & chọn bộ lọc
  const fetchAdminLogs = useCallback(async () => {
    setAdminLoading(true);
    try {
      const [logsData, summaryData] = await Promise.all([
        // SD-19.17. GET /api/v1/admin/audit-logs
        AdminAuditLogService.getLogs({
          search: debouncedAdminSearch.trim() || undefined,
          module: adminAppliedFilters.module || undefined,
          actorEmail: adminAppliedFilters.actorEmail || undefined,
          status: adminAppliedFilters.status || undefined,
          startDate: adminAppliedFilters.startDate || undefined,
          endDate: adminAppliedFilters.endDate || undefined,
          page: adminPage,
          size: adminPageSize,
        }),
        AdminAuditLogService.getSummary(),
      ]);
      const items = logsData.items || [];
      // SD-19.23. Hiển thị bảng & chi tiết thao tác
      setAdminLogs(items);
      setAdminTotalPages(Math.max(1, logsData.totalPages || 1));
      setAdminTotalElements(logsData.totalElements || 0);
      setAdminSummary(summaryData);
      setSelectedAdminLog((prev) => {
        if (prev && items.some((item) => item.id === prev.id)) return prev;
        return items[0] || null;
      });
    } catch (err) {
      console.error('Lỗi tải nhật ký quản trị:', err);
    } finally {
      setAdminLoading(false);
    }
  }, [debouncedAdminSearch, adminAppliedFilters, adminPage, adminPageSize]);

  const fetchInventoryLogs = useCallback(async () => {
    setInvLoading(true);
    try {
      const [logsData, summaryData] = await Promise.all([
        AdminBatchesService.getAuditLogs({
          search: debouncedInvSearch.trim() || undefined,
          categoryGroup: invAppliedFilters.categoryGroup || undefined,
          performedBy: invAppliedFilters.performedBy || undefined,
          startDate: invAppliedFilters.startDate || undefined,
          endDate: invAppliedFilters.endDate || undefined,
          page: invPage,
          size: invPageSize,
        }),
        AdminBatchesService.getAuditLogSummary(),
      ]);
      const items = logsData.items || [];
      setInvLogs(items);
      setInvTotalPages(Math.max(1, logsData.totalPages || 1));
      setInvTotalElements(logsData.totalElements || 0);
      setInvSummary(summaryData);
      setSelectedInvLog((prev) => {
        if (prev && items.some((item) => item.id === prev.id)) return prev;
        return items[0] || null;
      });
    } catch (err) {
      console.error('Lỗi tải sổ cái tồn kho:', err);
    } finally {
      setInvLoading(false);
    }
  }, [debouncedInvSearch, invAppliedFilters, invPage, invPageSize]);

  useEffect(() => {
    void AdminBatchesService.getAuditLogSummary()
      .then((data) => setInvSummary(data))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (activeTab === 'admin_activity') {
      void fetchAdminLogs();
    } else {
      void fetchInventoryLogs();
    }
  }, [activeTab, fetchAdminLogs, fetchInventoryLogs]);

  const adminActiveFilterCount = useMemo(() => {
    let count = 0;
    if (adminAppliedFilters.module) count++;
    if (adminAppliedFilters.actorEmail) count++;
    if (adminAppliedFilters.status) count++;
    if (adminAppliedFilters.startDate) count++;
    if (adminAppliedFilters.endDate) count++;
    return count;
  }, [adminAppliedFilters]);

  const invActiveFilterCount = useMemo(() => {
    let count = 0;
    if (invAppliedFilters.categoryGroup) count++;
    if (invAppliedFilters.performedBy) count++;
    if (invAppliedFilters.startDate) count++;
    if (invAppliedFilters.endDate) count++;
    return count;
  }, [invAppliedFilters]);

  const parsedSelectedDetails = useMemo(
    () => parseDetailsObject(selectedAdminLog?.details),
    [selectedAdminLog?.details]
  );

  // SD-19.16. Mở Nhật ký hoạt động & chọn bộ lọc
  const handleApplyAdminFilters = () => {
    setAdminAppliedFilters(adminDraftFilters);
    setAdminPage(0);
  };

  const handleResetAdminFilters = () => {
    setAdminDraftFilters(EMPTY_ADMIN_FILTERS);
    setAdminAppliedFilters(EMPTY_ADMIN_FILTERS);
    setAdminSearch('');
    setAdminPage(0);
  };

  const handleApplyInvFilters = () => {
    setInvAppliedFilters(invDraftFilters);
    setInvPage(0);
  };

  const handleResetInvFilters = () => {
    setInvDraftFilters(EMPTY_INVENTORY_FILTERS);
    setInvAppliedFilters(EMPTY_INVENTORY_FILTERS);
    setInvSearch('');
    setInvPage(0);
  };

  const isCurrentLoading = activeTab === 'admin_activity' ? adminLoading : invLoading;

  return (
    <div className="space-y-4">
      <AdminPageHeader
        title="Nhật ký Hoạt động"
        description="Ghi nhận đầy đủ thao tác của Quản trị viên, Nhân viên trên các phân hệ và sổ cái biến động tồn kho phục vụ tra cứu, đối soát."
        actions={
          <button
            type="button"
            onClick={() => {
              if (activeTab === 'admin_activity') void fetchAdminLogs();
              else void fetchInventoryLogs();
            }}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
          >
            <RefreshCw className={`h-4 w-4 ${isCurrentLoading ? 'animate-spin' : ''}`} /> Làm mới
          </button>
        }
      />

      {/* Tabs chuyển đổi giữa Nhật ký quản trị & Sổ cái tồn kho */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setActiveTab('admin_activity')}
          className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-xs font-bold transition ${
            activeTab === 'admin_activity'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:text-slate-900'
          }`}
        >
          <Activity className="h-4 w-4" />
          Hoạt động quản trị
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-black text-slate-600">
            {adminSummary.totalCount}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('inventory_ledger')}
          className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-xs font-bold transition ${
            activeTab === 'inventory_ledger'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:text-slate-900'
          }`}
        >
          <Boxes className="h-4 w-4" />
          Biến động tồn kho
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-black text-slate-600">
            {invSummary.total}
          </span>
        </button>
      </div>

      {/* ════════════════════════════════════════════════════════════════════════
          TAB 1: HOẠT ĐỘNG QUẢN TRỊ (TOÀN HỆ THỐNG)
          ════════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'admin_activity' && (
        <>
          <AdminStickyFilter
            key="admin_activity"
            activeCount={adminActiveFilterCount}
            onReset={handleResetAdminFilters}
            title="Bộ lọc & Tìm kiếm Hoạt động quản trị"
          >
                <div className="space-y-3 bg-slate-50/50 p-4">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">Phân hệ thao tác</label>
                      <select
                        value={adminDraftFilters.module}
                        onChange={(e) => setAdminDraftFilters((prev) => ({ ...prev, module: e.target.value }))}
                        className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 outline-none transition focus:border-slate-400"
                      >
                        {MODULE_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">Người thực hiện</label>
                      <select
                        value={adminDraftFilters.actorEmail}
                        onChange={(e) => setAdminDraftFilters((prev) => ({ ...prev, actorEmail: e.target.value }))}
                        className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 outline-none transition focus:border-slate-400"
                      >
                        <option value="">Tất cả tài khoản ({adminSummary.actors.length})</option>
                        {adminSummary.actors.map((email) => (
                          <option key={email} value={email}>
                            {email}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">Kết quả</label>
                      <select
                        value={adminDraftFilters.status}
                        onChange={(e) => setAdminDraftFilters((prev) => ({ ...prev, status: e.target.value }))}
                        className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 outline-none transition focus:border-slate-400"
                      >
                        <option value="">Tất cả kết quả</option>
                        <option value="SUCCESS">Thành công ({adminSummary.successCount})</option>
                        <option value="FAILED">Thất bại ({adminSummary.failedCount})</option>
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">Từ ngày</label>
                      <input
                        type="date"
                        value={adminDraftFilters.startDate}
                        onChange={(e) => setAdminDraftFilters((prev) => ({ ...prev, startDate: e.target.value }))}
                        className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 outline-none transition focus:border-slate-400"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">Đến ngày</label>
                      <input
                        type="date"
                        value={adminDraftFilters.endDate}
                        onChange={(e) => setAdminDraftFilters((prev) => ({ ...prev, endDate: e.target.value }))}
                        className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 outline-none transition focus:border-slate-400"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <AdminDatePresetBar
                      from={adminDraftFilters.startDate}
                      to={adminDraftFilters.endDate}
                      allowAll
                      onSelect={(next) => {
                        const updated = {
                          ...adminDraftFilters,
                          startDate: next.from,
                          endDate: next.to,
                        };
                        setAdminDraftFilters(updated);
                        setAdminAppliedFilters(updated);
                        setAdminPage(0);
                      }}
                    />
                    <button
                      type="button"
                      onClick={handleApplyAdminFilters}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-slate-800"
                    >
                      Áp dụng bộ lọc
                    </button>
                  </div>
                </div>
          </AdminStickyFilter>

          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
            {/* Bảng Nhật ký Hoạt động Quản trị */}
            <div className="flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs lg:col-span-7 xl:col-span-8">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-3.5">
                <div className="relative min-w-[240px] flex-1 sm:max-w-sm">
                  <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Tìm hành động, đối tượng, email, nội dung lỗi..."
                    value={adminSearch}
                    onChange={(e) => setAdminSearch(e.target.value)}
                    className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50/60 pl-8 pr-7 text-xs font-semibold outline-none transition focus:border-slate-400 focus:bg-white"
                  />
                  {adminSearch && (
                    <button
                      type="button"
                      onClick={() => setAdminSearch('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const next = { ...adminAppliedFilters, status: '' };
                      setAdminDraftFilters(next);
                      setAdminAppliedFilters(next);
                      setAdminPage(0);
                    }}
                    className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition ${
                      !adminAppliedFilters.status
                        ? 'bg-slate-900 text-white'
                        : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    Tất cả ({adminSummary.totalCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = { ...adminAppliedFilters, status: 'SUCCESS' };
                      setAdminDraftFilters(next);
                      setAdminAppliedFilters(next);
                      setAdminPage(0);
                    }}
                    className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition ${
                      adminAppliedFilters.status === 'SUCCESS'
                        ? 'bg-emerald-600 text-white'
                        : 'border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                    }`}
                  >
                    Thành công ({adminSummary.successCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = { ...adminAppliedFilters, status: 'FAILED' };
                      setAdminDraftFilters(next);
                      setAdminAppliedFilters(next);
                      setAdminPage(0);
                    }}
                    className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition ${
                      adminAppliedFilters.status === 'FAILED'
                        ? 'bg-rose-600 text-white'
                        : 'border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                    }`}
                  >
                    Thất bại ({adminSummary.failedCount})
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[740px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50/80 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                      <th className="whitespace-nowrap py-3 pl-4 pr-2">Thời gian</th>
                      <th className="whitespace-nowrap px-2 py-3">Người thực hiện</th>
                      <th className="whitespace-nowrap px-2 py-3">Phân hệ</th>
                      <th className="whitespace-nowrap px-2 py-3">Hành động & Đối tượng</th>
                      <th className="whitespace-nowrap py-3 pl-2 pr-4 text-right">Kết quả</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {adminLoading && (showAdminLoading || adminLogs.length === 0) ? (
                      showAdminLoading ? (
                        <tr>
                          <td colSpan={5} className="py-12 text-center text-slate-400">
                            <Loader2 className="mx-auto mb-2 h-6 w-6 animate-spin text-blue-600" />
                            Đang tải nhật ký hoạt động...
                          </td>
                        </tr>
                      ) : (
                        <tr>
                          <td colSpan={5} className="py-12" />
                        </tr>
                      )
                    ) : adminLogs.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-14 text-center text-slate-400">
                          <History className="mx-auto mb-2 h-8 w-8 text-slate-300" />
                          <p className="font-bold text-slate-600">Chưa có bản ghi hoạt động phù hợp</p>
                          <p className="mt-1 text-[11px] text-slate-400">
                            Mọi thao tác tạo, sửa, xóa, duyệt hoặc lỗi phát sinh trên cổng quản trị sẽ tự động được ghi nhận tại đây.
                          </p>
                        </td>
                      </tr>
                    ) : (
                      adminLogs.map((log) => {
                        const mod = getModuleMeta(log.module);
                        const isSelected = selectedAdminLog?.id === log.id;
                        const isSuccess = log.status === 'SUCCESS';
                        return (
                          <tr
                            key={log.id}
                            onClick={() => setSelectedAdminLog(log)}
                            className={`cursor-pointer transition ${
                              isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                            }`}
                          >
                            <td className="whitespace-nowrap py-2.5 pl-4 pr-2 font-mono text-[11px] text-slate-500">
                              {log.formattedCreatedAt || new Date(log.createdAt).toLocaleString('vi-VN')}
                            </td>
                            <td className="px-2 py-2.5">
                              <p className="max-w-[160px] truncate font-bold text-slate-900" title={log.actorName || log.actorEmail}>
                                {log.actorName || log.actorEmail}
                              </p>
                              <p className="max-w-[160px] truncate text-[10px] text-slate-500" title={log.actorEmail}>
                                {log.actorRole ? getRoleDisplayName(log.actorRole) : log.actorEmail}
                              </p>
                            </td>
                            <td className="whitespace-nowrap px-2 py-2.5">
                              <span className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-bold ${mod.badgeClass}`}>
                                {mod.label}
                              </span>
                            </td>
                            <td className="px-2 py-2.5">
                              <p className="max-w-[260px] truncate font-bold text-slate-900" title={log.actionLabel}>
                                {log.actionLabel}
                              </p>
                              <p className="max-w-[260px] truncate text-[11px] text-slate-500" title={log.targetLabel || log.summary || undefined}>
                                {log.targetLabel || log.summary || '—'}
                              </p>
                            </td>
                            <td className="whitespace-nowrap py-2.5 pl-2 pr-4 text-right">
                              <span
                                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                                  isSuccess
                                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                    : 'border-rose-200 bg-rose-50 text-rose-700'
                                }`}
                              >
                                {isSuccess ? <CheckCircle2 className="h-3 w-3" /> : <XCircle className="h-3 w-3" />}
                                {isSuccess ? 'Thành công' : 'Thất bại'}
                              </span>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              <AdminPagination
                page={adminPage}
                totalPages={adminTotalPages}
                totalElements={adminTotalElements}
                pageSize={adminPageSize}
                visibleCount={adminLogs.length}
                itemLabel="bản ghi hoạt động"
                onPageChange={setAdminPage}
              />
            </div>

            {/* Panel Chi tiết bản ghi Hoạt động Quản trị */}
            <div className="lg:col-span-5 xl:col-span-4 lg:sticky lg:top-14">
              <AdminDetailPanel ariaLabel="Chi tiết Hoạt động quản trị" className="2xl:top-14 2xl:max-h-[calc(100dvh-9rem)]">
                {!selectedAdminLog ? (
                  <AdminDetailEmptyState
                    icon={<Clock className="h-8 w-8 text-blue-500" />}
                    title="Chưa chọn bản ghi"
                    description="Chọn một bản ghi trong bảng bên trái để xem chi tiết người thực hiện và nội dung thao tác."
                  />
                ) : (
                  <div className="space-y-3.5 p-4 text-xs">
                    {/* 1. Thông tin sự kiện */}
                    <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-[11px] font-black uppercase tracking-wider text-slate-400">
                          Bản ghi #{selectedAdminLog.id}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-bold ${getModuleMeta(selectedAdminLog.module).badgeClass}`}>
                            {getModuleMeta(selectedAdminLog.module).label}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                              selectedAdminLog.status === 'SUCCESS'
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                : 'border-rose-200 bg-rose-50 text-rose-700'
                            }`}
                          >
                            {selectedAdminLog.status === 'SUCCESS' ? 'Thành công' : 'Thất bại'}
                          </span>
                        </div>
                      </div>
                      <h4 className="mt-2 text-sm font-black text-slate-950">{selectedAdminLog.actionLabel}</h4>
                      {selectedAdminLog.summary && (
                        <p className="mt-1 text-xs leading-5 text-slate-600">{selectedAdminLog.summary}</p>
                      )}
                      <div className="mt-2.5 border-t border-slate-200/70 pt-2 text-[11px] text-slate-500">
                        Thời gian:{' '}
                        <strong className="text-slate-700">
                          {selectedAdminLog.formattedCreatedAt || new Date(selectedAdminLog.createdAt).toLocaleString('vi-VN')}
                        </strong>
                      </div>
                    </div>

                    {/* Khung lỗi nếu FAILED */}
                    {selectedAdminLog.status !== 'SUCCESS' && selectedAdminLog.errorMessage && (
                      <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-rose-800">
                        <div className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wide text-rose-700">
                          <AlertCircle className="h-3.5 w-3.5" />
                          Nguyên nhân lỗi ghi nhận
                        </div>
                        <p className="mt-1.5 text-xs font-semibold leading-5">{selectedAdminLog.errorMessage}</p>
                      </div>
                    )}

                    {/* 2. Người thực hiện & Đối tượng tác động */}
                    <div className="space-y-2 rounded-xl border border-slate-200 p-3.5">
                      <p className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                        Người thực hiện & Đối tượng
                      </p>
                      <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-2">
                        <span className="text-slate-500">Tài khoản</span>
                        <span className="text-right font-bold text-slate-900">
                          {selectedAdminLog.actorName || selectedAdminLog.actorEmail}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-2">
                        <span className="text-slate-500">Email</span>
                        <span className="truncate font-mono text-[11px] font-semibold text-slate-700">
                          {selectedAdminLog.actorEmail}
                        </span>
                      </div>
                      {selectedAdminLog.actorRole && (
                        <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-2">
                          <span className="text-slate-500">Vai trò</span>
                          <span className="font-bold text-slate-800">
                            {getRoleDisplayName(selectedAdminLog.actorRole)}
                          </span>
                        </div>
                      )}
                      <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-2">
                        <span className="text-slate-500">Đối tượng</span>
                        <span className="max-w-[200px] truncate text-right font-bold text-slate-900" title={selectedAdminLog.targetLabel || undefined}>
                          {selectedAdminLog.targetLabel || '—'}
                        </span>
                      </div>
                      {selectedAdminLog.targetId && (
                        <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-2">
                          <span className="text-slate-500">Mã định danh</span>
                          <span className="font-mono text-[11px] font-bold text-blue-600">{selectedAdminLog.targetId}</span>
                        </div>
                      )}
                      {(() => {
                        const targetLink = getTargetLink(selectedAdminLog);
                        if (!targetLink) return null;
                        return (
                          <div className="pt-1">
                            <Link
                              to={targetLink.to}
                              className="inline-flex items-center gap-1.5 text-[11px] font-bold text-blue-600 hover:underline"
                            >
                              {targetLink.label} <ExternalLink className="h-3 w-3" />
                            </Link>
                          </div>
                        );
                      })()}
                    </div>

                    {/* 3. Nội dung thao tác */}
                    {parsedSelectedDetails && (
                      <div className="space-y-2.5 rounded-xl border border-slate-200 p-3.5">
                        <p className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                          Nội dung thao tác
                        </p>

                        <div className="space-y-2.5">
                          {parsedSelectedDetails.request && Object.keys(parsedSelectedDetails.request).length > 0 && (
                            <div>
                              <p className="mb-1 text-[10px] font-bold uppercase tracking-wide text-slate-500">
                                Thông tin đã nhập
                              </p>
                              <div className="divide-y divide-slate-100 rounded-lg border border-slate-100 bg-slate-50/70">
                                {Object.entries(parsedSelectedDetails.request).map(([k, v]) => (
                                  <div key={`req-${k}`} className="flex items-start justify-between gap-3 px-2.5 py-1.5 text-[11px]">
                                    <span className="shrink-0 font-semibold text-slate-500">
                                      {DETAIL_KEY_LABELS[k] || k}
                                    </span>
                                    <span className="break-all text-right font-semibold text-slate-800">
                                      {formatDetailValue(k, v)}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {parsedSelectedDetails.params &&
                            Object.keys(parsedSelectedDetails.params).length > 0 &&
                            JSON.stringify(parsedSelectedDetails.params) !== JSON.stringify(parsedSelectedDetails.request) && (
                            <div>
                              <p className="mb-1 text-[10px] font-bold uppercase tracking-wide text-slate-500">
                                Tùy chọn áp dụng
                              </p>
                              <div className="divide-y divide-slate-100 rounded-lg border border-slate-100 bg-slate-50/70">
                                {Object.entries(parsedSelectedDetails.params).map(([k, v]) => (
                                  <div key={`prm-${k}`} className="flex items-start justify-between gap-3 px-2.5 py-1.5 text-[11px]">
                                    <span className="shrink-0 font-semibold text-slate-500">
                                      {DETAIL_KEY_LABELS[k] || k}
                                    </span>
                                    <span className="break-all text-right font-semibold text-slate-800">
                                      {formatDetailValue(k, v)}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {parsedSelectedDetails.result && Object.keys(parsedSelectedDetails.result).length > 0 && (
                            <div>
                              <p className="mb-1 text-[10px] font-bold uppercase tracking-wide text-slate-500">
                                Kết quả sau thao tác
                              </p>
                              <div className="divide-y divide-slate-100 rounded-lg border border-slate-100 bg-slate-50/70">
                                {Object.entries(parsedSelectedDetails.result).map(([k, v]) => (
                                  <div key={`res-${k}`} className="flex items-start justify-between gap-3 px-2.5 py-1.5 text-[11px]">
                                    <span className="shrink-0 font-semibold text-slate-500">
                                      {DETAIL_KEY_LABELS[k] || k}
                                    </span>
                                    <span className="break-all text-right font-semibold text-slate-800">
                                      {formatDetailValue(k, v)}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </AdminDetailPanel>
            </div>
          </div>
        </>
      )}

      {/* ════════════════════════════════════════════════════════════════════════
          TAB 2: BIẾN ĐỘNG TỒN KHO (SỔ CÁI XUẤT - NHẬP - TỒN)
          ════════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'inventory_ledger' && (
        <>
          <AdminStickyFilter
            key="inventory_ledger"
            activeCount={invActiveFilterCount}
            onReset={handleResetInvFilters}
            title="Bộ lọc & Tìm kiếm Biến động tồn kho"
          >
                <div className="space-y-3 bg-slate-50/50 p-4">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">Người thực hiện</label>
                      <select
                        value={invDraftFilters.performedBy}
                        onChange={(e) => setInvDraftFilters((prev) => ({ ...prev, performedBy: e.target.value }))}
                        className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 outline-none transition focus:border-slate-400"
                      >
                        <option value="">Tất cả tài khoản ({invSummary.performers.length})</option>
                        {invSummary.performers.map((performer) => (
                          <option key={performer} value={performer}>
                            {performer}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">Loại biến động</label>
                      <select
                        value={invDraftFilters.categoryGroup}
                        onChange={(e) => setInvDraftFilters((prev) => ({ ...prev, categoryGroup: e.target.value }))}
                        className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 outline-none transition focus:border-slate-400"
                      >
                        <option value="">Tất cả loại biến động</option>
                        <option value="IMPORT">Nhập kho / Lô hàng</option>
                        <option value="ORDER">Bán hàng & Đơn hàng</option>
                        <option value="RESTOCK">Hoàn kho & Trả hàng</option>
                        <option value="ADJUSTMENT">Kiểm kê & Điều chỉnh</option>
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">Từ ngày</label>
                      <input
                        type="date"
                        value={invDraftFilters.startDate}
                        onChange={(e) => setInvDraftFilters((prev) => ({ ...prev, startDate: e.target.value }))}
                        className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 outline-none transition focus:border-slate-400"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">Đến ngày</label>
                      <input
                        type="date"
                        value={invDraftFilters.endDate}
                        onChange={(e) => setInvDraftFilters((prev) => ({ ...prev, endDate: e.target.value }))}
                        className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 outline-none transition focus:border-slate-400"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <AdminDatePresetBar
                      from={invDraftFilters.startDate}
                      to={invDraftFilters.endDate}
                      allowAll
                      onSelect={(next) => {
                        const updated = {
                          ...invDraftFilters,
                          startDate: next.from,
                          endDate: next.to,
                        };
                        setInvDraftFilters(updated);
                        setInvAppliedFilters(updated);
                        setInvPage(0);
                      }}
                    />
                    <button
                      type="button"
                      onClick={handleApplyInvFilters}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-slate-800"
                    >
                      Áp dụng bộ lọc
                    </button>
                  </div>
                </div>
          </AdminStickyFilter>

          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
            <div className="flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs lg:col-span-7 xl:col-span-8">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-3.5">
                <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
                  <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Tìm mã SKU, sản phẩm, mã đơn..."
                    value={invSearch}
                    onChange={(e) => setInvSearch(e.target.value)}
                    className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50/60 pl-8 pr-7 text-xs font-semibold outline-none transition focus:border-slate-400 focus:bg-white"
                  />
                  {invSearch && (
                    <button
                      type="button"
                      onClick={() => setInvSearch('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <span className="text-xs font-semibold text-slate-500">
                  Hiển thị <strong className="text-slate-900">{invTotalElements}</strong> biến động tồn kho
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50/80 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                      <th className="whitespace-nowrap py-3 pl-4 pr-2">Thời gian</th>
                      <th className="whitespace-nowrap px-2 py-3">Loại biến động</th>
                      <th className="whitespace-nowrap px-2 py-3">Sản phẩm / Biến thể</th>
                      <th className="whitespace-nowrap px-2 py-3 text-center">Biến động</th>
                      <th className="whitespace-nowrap px-2 py-3">Người thực hiện</th>
                      <th className="whitespace-nowrap py-3 pl-2 pr-4 text-right">Chứng từ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {invLoading && (showInvLoading || invLogs.length === 0) ? (
                      showInvLoading ? (
                        <tr>
                          <td colSpan={6} className="py-12 text-center text-slate-400">
                            <Loader2 className="mx-auto mb-2 h-6 w-6 animate-spin text-blue-600" />
                            Đang tải dữ liệu sổ cái tồn kho...
                          </td>
                        </tr>
                      ) : (
                        <tr>
                          <td colSpan={6} className="py-12" />
                        </tr>
                      )
                    ) : invLogs.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-14 text-center text-slate-400">
                          <History className="mx-auto mb-2 h-8 w-8 text-slate-300" />
                          <p className="font-bold text-slate-600">Không tìm thấy biến động tồn kho phù hợp</p>
                        </td>
                      </tr>
                    ) : (
                      invLogs.map((log) => {
                        const meta = getInventoryActionMetadata(log.changeType);
                        const ActionIcon = meta.icon;
                        const prevStock = log.previousStock ?? log.balanceBefore;
                        const currStock = log.currentStock ?? log.balanceAfter;
                        const delta = formatDelta(prevStock, currStock);
                        const isSelected = selectedInvLog?.id === log.id;

                        return (
                          <tr
                            key={log.id}
                            onClick={() => setSelectedInvLog(log)}
                            className={`cursor-pointer transition ${
                              isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                            }`}
                          >
                            <td className="whitespace-nowrap py-2.5 pl-4 pr-2 font-mono text-[11px] text-slate-500">
                              {log.formattedCreatedAt || new Date(log.createdAt).toLocaleString('vi-VN')}
                            </td>
                            <td className="whitespace-nowrap px-2 py-2.5">
                              <span
                                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${meta.badgeClass}`}
                              >
                                <ActionIcon className="h-3 w-3" />
                                {meta.label}
                              </span>
                            </td>
                            <td className="px-2 py-2.5">
                              <div className="max-w-[200px] truncate font-bold text-slate-900" title={log.productName}>
                                {log.productName || 'Sản phẩm không xác định'}
                              </div>
                              <div className="font-mono text-[10px] text-slate-400">
                                {log.variantSku || log.sku}{' '}
                                {log.variantSize || log.size ? `· Size ${log.variantSize || log.size}` : ''}
                              </div>
                            </td>
                            <td className="whitespace-nowrap px-2 py-2.5 text-center">
                              {delta ? (
                                <span className={delta.className}>{delta.text}</span>
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                              <div className="text-[10px] text-slate-400">
                                {prevStock ?? '—'} → {currStock ?? '—'}
                              </div>
                            </td>
                            <td className="whitespace-nowrap px-2 py-2.5">
                              <div className="flex items-center gap-1 text-[11px] font-bold text-slate-700">
                                <UserCheck className="h-3 w-3 text-slate-400" />
                                {log.performedBy || 'Hệ thống'}
                              </div>
                            </td>
                            <td className="whitespace-nowrap py-2.5 pl-2 pr-4 text-right font-mono text-[11px] text-slate-600">
                              {log.orderCode ? (
                                <span className="text-blue-600">{log.orderCode}</span>
                              ) : log.batchCode ? (
                                <span className="font-bold text-emerald-700">{log.batchCode}</span>
                              ) : (
                                '—'
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              <AdminPagination
                page={invPage}
                totalPages={invTotalPages}
                totalElements={invTotalElements}
                pageSize={invPageSize}
                visibleCount={invLogs.length}
                itemLabel="biến động tồn kho"
                onPageChange={setInvPage}
              />
            </div>

            {/* Panel Chi tiết Biến động Tồn kho */}
            <div className="lg:col-span-5 xl:col-span-4 lg:sticky lg:top-14">
              <AdminDetailPanel ariaLabel="Chi tiết Biến động tồn kho" className="2xl:top-14 2xl:max-h-[calc(100dvh-9rem)]">
                {!selectedInvLog ? (
                  <AdminDetailEmptyState
                    icon={<Clock className="h-8 w-8 text-blue-500" />}
                    title="Chưa chọn bản ghi"
                    description="Chọn một bản ghi biến động tồn kho trong bảng bên trái để xem chi tiết đối soát."
                  />
                ) : (
                  <div className="space-y-4 p-4">
                    <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                          Mã bản ghi #{selectedInvLog.id}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                            getInventoryActionMetadata(selectedInvLog.changeType).badgeClass
                          }`}
                        >
                          {getInventoryActionMetadata(selectedInvLog.changeType).label}
                        </span>
                      </div>
                      <h4 className="mt-2 text-sm font-black text-slate-900">{selectedInvLog.productName}</h4>
                      <p className="mt-0.5 font-mono text-xs text-slate-500">
                        SKU: {selectedInvLog.variantSku || selectedInvLog.sku}{' '}
                        {selectedInvLog.variantSize || selectedInvLog.size
                          ? `· Size ${selectedInvLog.variantSize || selectedInvLog.size}`
                          : ''}
                      </p>
                    </div>

                    <div className="rounded-xl border border-slate-200 p-3.5">
                      <p className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                        Đối soát tồn kho thực tế
                      </p>
                      <div className="mt-2.5 grid grid-cols-3 gap-2 text-center">
                        <div className="rounded-lg bg-slate-50 p-2">
                          <p className="text-[10px] font-bold text-slate-400">Trước thao tác</p>
                          <p className="mt-1 text-base font-black text-slate-700">
                            {selectedInvLog.previousStock ?? selectedInvLog.balanceBefore ?? '—'}
                          </p>
                        </div>
                        <div className="rounded-lg bg-slate-50 p-2">
                          <p className="text-[10px] font-bold text-slate-400">Biến động</p>
                          <p className="mt-1 text-base font-black text-slate-900">
                            {formatDelta(
                              selectedInvLog.previousStock ?? selectedInvLog.balanceBefore,
                              selectedInvLog.currentStock ?? selectedInvLog.balanceAfter
                            )?.text ?? '—'}
                          </p>
                        </div>
                        <div className="rounded-lg bg-slate-50 p-2">
                          <p className="text-[10px] font-bold text-slate-400">Sau thao tác</p>
                          <p className="mt-1 text-base font-black text-slate-900">
                            {selectedInvLog.currentStock ?? selectedInvLog.balanceAfter ?? '—'}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2 rounded-xl border border-slate-200 p-3.5 text-xs">
                      <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                        <span className="text-slate-500">Người thực hiện</span>
                        <span className="font-bold text-slate-900">{selectedInvLog.performedBy || 'Hệ thống'}</span>
                      </div>
                      <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                        <span className="text-slate-500">Thời gian ghi nhận</span>
                        <span className="font-semibold text-slate-700">
                          {selectedInvLog.formattedCreatedAt || new Date(selectedInvLog.createdAt).toLocaleString('vi-VN')}
                        </span>
                      </div>
                      {selectedInvLog.orderCode && (
                        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                          <span className="text-slate-500">Đơn hàng liên quan</span>
                          <Link
                            to={`/admin/orders?query=${encodeURIComponent(selectedInvLog.orderCode)}`}
                            className="flex items-center gap-1 font-mono font-bold text-blue-600 hover:underline"
                          >
                            {selectedInvLog.orderCode} <ExternalLink className="h-3 w-3" />
                          </Link>
                        </div>
                      )}
                      {selectedInvLog.batchCode && (
                        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                          <span className="text-slate-500">Lô hàng nhập</span>
                          <Link
                            to={`/admin/batches?search=${encodeURIComponent(selectedInvLog.batchCode)}`}
                            className="flex items-center gap-1 font-mono font-bold text-emerald-700 hover:underline"
                          >
                            {selectedInvLog.batchCode} <ExternalLink className="h-3 w-3" />
                          </Link>
                        </div>
                      )}
                      {selectedInvLog.unitCost != null && (
                        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                          <span className="text-slate-500">Đơn giá vốn</span>
                          <span className="font-bold text-slate-900">{formatVND(selectedInvLog.unitCost)}</span>
                        </div>
                      )}
                      <div>
                        <span className="block text-slate-500">Ghi chú nghiệp vụ</span>
                        <p className="mt-1 rounded-lg bg-slate-50 p-2 text-[11px] font-medium text-slate-700">
                          {selectedInvLog.note || selectedInvLog.reason || 'Không có ghi chú bổ sung.'}
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </AdminDetailPanel>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
