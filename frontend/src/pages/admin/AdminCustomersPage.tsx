import {
  Search,
  Ban,
  CheckCircle2,
  RefreshCw,
  Loader2,
  Download,
  ShoppingBag,
  MapPin,
  Award,
  Send,
  Package,
  Eye,
  ExternalLink,
  MessageSquare,
  Star,
  Mail,
  EyeOff,
  Lock,
} from "lucide-react";
import { isAxiosError } from "axios";
import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { useDelayedLoading } from "../../hooks/useDelayedLoading";
import {
  AdminUserService,
  type AdminUserQueryParams,
  type UserResponse,
  type CustomerDetailResponse,
} from "../../services/admin/adminUserService";
import {
  ContactService,
  type ContactResponse,
  type ContactStatusType,
} from "../../services/contactService";
import {
  ReviewService,
  type ReviewResponse,
} from "../../services/reviewService";
import {
  VoucherService,
  type VoucherResponse,
} from "../../services/voucherService";
import {
  AdminOrderService,
  type OrderResponse,
} from "../../services/admin/adminOrderService";
import {
  ORDER_STATUS_META,
  PAYMENT_STATUS_META,
} from "../../utils/adminOrderPresentation";
import AdminOrderDetailPanel from "../../components/admin/orders/AdminOrderDetailPanel";
import toast from "react-hot-toast";
import AdminPageHeader from "../../components/admin/AdminPageHeader";
import AdminFilterHeader from "../../components/admin/AdminFilterHeader";
import { AdminDetailEmptyState, AdminDetailPanel } from "../../components/admin/AdminDetailPanel";
import AdminPagination from "../../components/admin/AdminPagination";

const PAGE_SIZE = 10;

const formatVND = (val?: number) => {
  return (val || 0).toLocaleString("vi-VN") + " đ";
};

const getApiErrorMessage = (error: unknown, fallback: string): string => {
  if (!isAxiosError<{ message?: string }>(error)) return fallback;
  return error.response?.data?.message || fallback;
};

export default function AdminCustomersPage() {
  const navigate = useNavigate();
  const { user: currentAuthUser } = useAuth();
  const normalizedCurrentRole = (currentAuthUser?.role || "").trim().toUpperCase();
  const canHideOrRestoreReviews =
    normalizedCurrentRole === "ROLE_SUPER_ADMIN" ||
    normalizedCurrentRole === "SUPER_ADMIN" ||
    normalizedCurrentRole === "ROLE_ADMIN" ||
    normalizedCurrentRole === "ADMIN";

  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get("tab");
  const [workspaceTab, setWorkspaceTab] = useState<"customers" | "contacts" | "reviews">(
    initialTab === "contacts" ? "contacts" : initialTab === "reviews" ? "reviews" : "customers"
  );
  const [sendingVoucher, setSendingVoucher] = useState(false);

  // Contacts Support tab states
  const [contacts, setContacts] = useState<ContactResponse[]>([]);
  const [contactsLoading, setContactsLoading] = useState(false);
  const showContactsLoading = useDelayedLoading(contactsLoading);
  const [contactStatusFilter, setContactStatusFilter] = useState<"" | ContactStatusType>("");
  const [contactPage, setContactPage] = useState(0);
  const [contactTotalPages, setContactTotalPages] = useState(0);
  const [contactTotalElements, setContactTotalElements] = useState(0);
  const [updatingContactId, setUpdatingContactId] = useState<number | null>(null);

  // Review Moderation tab states
  const [adminReviews, setAdminReviews] = useState<ReviewResponse[]>([]);
  const [reviewsLoading, setReviewsLoading] = useState(false);
  const showReviewsLoading = useDelayedLoading(reviewsLoading);
  const [reviewStatusFilter, setReviewStatusFilter] = useState<string>("ALL");
  const [reviewPage, setReviewPage] = useState(0);
  const [reviewTotalPages, setReviewTotalPages] = useState(0);
  const [reviewTotalElements, setReviewTotalElements] = useState(0);
  const [updatingReviewId, setUpdatingReviewId] = useState<number | null>(null);
  const [replyingReviewId, setReplyingReviewId] = useState<number | null>(null);
  const [replyDraft, setReplyDraft] = useState<string>("");
  const [submittingReply, setSubmittingReply] = useState(false);

  const [users, setUsers] = useState<UserResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const showLoading = useDelayedLoading(loading);
  const [selectedCustomerId, setSelectedCustomerId] = useState<number | null>(null);
  const [customerDetail, setCustomerDetail] = useState<CustomerDetailResponse | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailTab, setDetailTab] = useState<"overview" | "orders" | "addresses">("overview");

  // Order Detail Modal states
  const [selectedOrderForDetail, setSelectedOrderForDetail] = useState<OrderResponse | null>(null);
  const [loadingOrderDetail, setLoadingOrderDetail] = useState(false);
  const [isOrderDetailModalOpen, setIsOrderDetailModalOpen] = useState(false);
  const [dispatchingShipment, setDispatchingShipment] = useState(false);

  // Filter states
  const [isFilterExpanded, setIsFilterExpanded] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [selectedStatus, setSelectedStatus] = useState<string>("Tất cả");
  const [selectedTier, setSelectedTier] = useState<string>("Tất cả");
  const [selectedLocation, setSelectedLocation] = useState<string>("Tất cả");
  const [selectedPurchased, setSelectedPurchased] = useState<string>("Tất cả");

  // Pagination
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [totalElements, setTotalElements] = useState(0);

  // Status confirm modal
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
  const [targetUser, setTargetUser] = useState<UserResponse | null>(null);

  // Open & view order detail
  const handleOpenOrderDetail = async (orderId: number) => {
    setIsOrderDetailModalOpen(true);
    setLoadingOrderDetail(true);
    try {
      const fullOrder = await AdminOrderService.getOrderById(orderId);
      setSelectedOrderForDetail(fullOrder);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Không thể tải chi tiết đơn hàng."));
      setIsOrderDetailModalOpen(false);
    } finally {
      setLoadingOrderDetail(false);
    }
  };

  const handleCloseOrderDetail = () => {
    setIsOrderDetailModalOpen(false);
    setSelectedOrderForDetail(null);
  };

  // Keyboard shortcut for closing order detail modal
  useEffect(() => {
    if (!isOrderDetailModalOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") handleCloseOrderDetail();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOrderDetailModalOpen]);

  const handleDispatchShipment = async () => {
    if (!selectedOrderForDetail) return;
    setDispatchingShipment(true);
    try {
      await AdminOrderService.dispatchShipment(selectedOrderForDetail.id);
      const updatedOrder = await AdminOrderService.getOrderById(selectedOrderForDetail.id);
      setSelectedOrderForDetail(updatedOrder);
      toast.success("Tạo vận đơn GHN thành công.");
      if (selectedCustomerId) {
        void fetchCustomerDetail(selectedCustomerId);
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Không thể tạo vận đơn GHN."));
    } finally {
      setDispatchingShipment(false);
    }
  };

  // Debounce search query
  useEffect(() => {
    const handler = setTimeout(() => setDebouncedQuery(searchQuery), 400);
    return () => clearTimeout(handler);
  }, [searchQuery]);

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    try {
      const params: AdminUserQueryParams = {
        page,
        size: PAGE_SIZE,
        role: "USER" // Strictly customers only
      };

      if (debouncedQuery.trim()) params.query = debouncedQuery.trim();
      if (selectedStatus === "Hoạt động") params.isActive = true;
      else if (selectedStatus === "Bị khóa") params.isActive = false;
      if (selectedTier !== "Tất cả") params.customerTier = selectedTier;
      if (selectedLocation !== "Tất cả") params.location = selectedLocation;
      if (selectedPurchased === "Đã mua hàng") params.hasPurchased = true;
      else if (selectedPurchased === "Chưa mua") params.hasPurchased = false;

      const res = await AdminUserService.getUsers(params);
      if (res && res.items) {
        setUsers(res.items);
        setTotalPages(res.totalPages);
        setTotalElements(res.totalElements);

        // Sync selected customer with current filtered results
        if (res.items.length === 0) {
          setSelectedCustomerId(null);
        } else if (selectedCustomerId === null || !res.items.some((u) => u.id === selectedCustomerId)) {
          setSelectedCustomerId(res.items[0].id);
        }
      }
    } catch (error: unknown) {
      toast.error(getApiErrorMessage(error, "Không thể tải danh sách khách hàng."));
    } finally {
      setLoading(false);
    }
  }, [debouncedQuery, page, selectedCustomerId, selectedLocation, selectedPurchased, selectedStatus, selectedTier]);

  const fetchAdminContacts = useCallback(async () => {
    setContactsLoading(true);
    try {
      const res = await ContactService.getAdminContacts({
        status: contactStatusFilter || undefined,
        page: contactPage,
        size: PAGE_SIZE,
      });
      setContacts(res?.content || []);
      setContactTotalPages(res?.totalPages || 0);
      setContactTotalElements(res?.totalElements || 0);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Không thể tải danh sách liên hệ hỗ trợ."), {
        id: "admin-contacts-load-error",
      });
    } finally {
      setContactsLoading(false);
    }
  }, [contactPage, contactStatusFilter]);

  const fetchModerationReviews = useCallback(async () => {
    setReviewsLoading(true);
    try {
      const res = await ReviewService.getAdminReviews({
        status: reviewStatusFilter === "ALL" ? undefined : reviewStatusFilter,
        page: reviewPage,
        size: PAGE_SIZE,
      });
      setAdminReviews(res?.content || []);
      setReviewTotalPages(res?.totalPages || 0);
      setReviewTotalElements(res?.totalElements || 0);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Không thể tải danh sách kiểm duyệt đánh giá."), {
        id: "admin-reviews-load-error",
      });
    } finally {
      setReviewsLoading(false);
    }
  }, [reviewPage, reviewStatusFilter]);

  useEffect(() => {
    const tabParam = searchParams.get("tab");
    if (tabParam === "contacts" && workspaceTab !== "contacts") setWorkspaceTab("contacts");
    else if (tabParam === "reviews" && workspaceTab !== "reviews") setWorkspaceTab("reviews");
  }, [searchParams, workspaceTab]);

  useEffect(() => {
    if (workspaceTab === "contacts") void fetchAdminContacts();
    else if (workspaceTab === "reviews") void fetchModerationReviews();
  }, [workspaceTab, fetchAdminContacts, fetchModerationReviews]);

  // Voucher picker modal state (BUG-13)
  const [voucherModalTarget, setVoucherModalTarget] = useState<{ customerId: number; email: string; vipPriority: boolean } | null>(null);
  const [activeVouchers, setActiveVouchers] = useState<VoucherResponse[]>([]);
  const [selectedVoucherCode, setSelectedVoucherCode] = useState<string>("");
  const [loadingVouchers, setLoadingVouchers] = useState(false);

  // Contact in-app reply modal state (BUG-15)
  const [replyContactTarget, setReplyContactTarget] = useState<ContactResponse | null>(null);
  const [contactReplyDraft, setContactReplyDraft] = useState("");
  const [sendingContactReply, setSendingContactReply] = useState(false);

  const handleSendPromotionalVoucher = async (customerId: number, email: string, vipPriority: boolean) => {
    setVoucherModalTarget({ customerId, email, vipPriority });
    setSelectedVoucherCode("");
    setLoadingVouchers(true);
    try {
      const res = await VoucherService.getVouchers(0, 50);
      const now = Date.now();
      const list = (res?.items || []).filter(
        (v) => v.isActive && (!v.expireAt || new Date(v.expireAt).getTime() > now) && (!v.startAt || new Date(v.startAt).getTime() <= now)
      );
      setActiveVouchers(list);
      if (list.length > 0) {
        setSelectedVoucherCode(list[0].code);
      }
    } catch {
      setActiveVouchers([]);
    } finally {
      setLoadingVouchers(false);
    }
  };

  const handleConfirmSendVoucher = async () => {
    if (!voucherModalTarget || sendingVoucher) return;
    setSendingVoucher(true);
    const toastId = toast.loading(voucherModalTarget.vipPriority ? "Đang cấp và gửi voucher VIP..." : "Đang gửi mã ưu đãi...");
    try {
      const voucher = await AdminUserService.sendPromotionalVoucher(
        voucherModalTarget.customerId,
        voucherModalTarget.vipPriority,
        selectedVoucherCode || undefined
      );
      toast.success(`Đã gửi mã ${voucher.code} tới ${voucherModalTarget.email}!`, { id: toastId });
      setVoucherModalTarget(null);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Không thể gửi mã ưu đãi lúc này."), { id: toastId });
    } finally {
      setSendingVoucher(false);
    }
  };

  const handleSubmitContactReply = async () => {
    if (!replyContactTarget) return;
    if (!contactReplyDraft.trim()) {
      toast.error("Vui lòng nhập nội dung phản hồi.");
      return;
    }
    setSendingContactReply(true);
    try {
      await ContactService.replyContact(replyContactTarget.id, contactReplyDraft.trim());
      toast.success(`Đã gửi email phản hồi tới ${replyContactTarget.email}.`);
      setReplyContactTarget(null);
      setContactReplyDraft("");
      await fetchAdminContacts();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Không thể gửi email phản hồi lúc này."));
    } finally {
      setSendingContactReply(false);
    }
  };

  const handleUpdateContactStatus = async (id: number, status: ContactStatusType) => {
    setUpdatingContactId(id);
    try {
      await ContactService.updateStatus(id, status);
      toast.success("Đã cập nhật trạng thái liên hệ.");
      await fetchAdminContacts();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Không thể cập nhật trạng thái liên hệ."));
    } finally {
      setUpdatingContactId(null);
    }
  };

  const handleUpdateReviewStatus = async (id: number, status: "APPROVED" | "HIDDEN" | "REJECTED") => {
    if (!canHideOrRestoreReviews) {
      toast.error("Chỉ Super Admin / Dev mới có thẩm quyền ẩn hoặc khôi phục đánh giá.");
      return;
    }
    setUpdatingReviewId(id);
    try {
      await ReviewService.updateReviewStatusAdmin(id, status);
      toast.success("Đã cập nhật trạng thái hiển thị đánh giá.");
      await fetchModerationReviews();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Không thể cập nhật trạng thái đánh giá."));
    } finally {
      setUpdatingReviewId(null);
    }
  };

  const handleOpenReplyEditor = (review: ReviewResponse) => {
    setReplyingReviewId(review.id);
    setReplyDraft(
      review.adminReply ||
        `PeakSneaker cảm ơn ${review.userName || "bạn"} đã tin tưởng mua sắm và chia sẻ trải nghiệm thực tế!`
    );
  };

  const handleSubmitReviewReply = async (reviewId: number) => {
    if (!replyDraft.trim()) {
      toast.error("Vui lòng nhập nội dung phản hồi cho khách hàng.");
      return;
    }
    setSubmittingReply(true);
    try {
      await ReviewService.replyToReview(reviewId, replyDraft.trim());
      toast.success("Đã gửi phản hồi đánh giá thành công!");
      setReplyingReviewId(null);
      setReplyDraft("");
      await fetchModerationReviews();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Không thể gửi phản hồi đánh giá."));
    } finally {
      setSubmittingReply(false);
    }
  };

  useEffect(() => {
    if (workspaceTab === "customers") {
      void fetchUsers();
    }
  }, [workspaceTab, fetchUsers]);

  // Fetch detailed customer info when selected
  const fetchCustomerDetail = useCallback(async (customerId: number) => {
    setLoadingDetail(true);
    try {
      const detail = await AdminUserService.getCustomerDetail(customerId);
      setCustomerDetail(detail);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Không thể tải chi tiết khách hàng."));
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  useEffect(() => {
    if (!selectedCustomerId) {
      setCustomerDetail(null);
      return;
    }
    void fetchCustomerDetail(selectedCustomerId);
  }, [selectedCustomerId, fetchCustomerDetail]);

  const handleClearFilters = () => {
    setSearchQuery("");
    setSelectedStatus("Tất cả");
    setSelectedTier("Tất cả");
    setSelectedLocation("Tất cả");
    setSelectedPurchased("Tất cả");
    setPage(0);
    toast.success("Đã đặt lại bộ lọc.");
  };

  const handleToggleStatus = async () => {
    if (!targetUser) return;
    const toastId = toast.loading("Đang cập nhật trạng thái...");
    try {
      await AdminUserService.updateUserStatus(targetUser.id, !targetUser.isActive);
      toast.success(targetUser.isActive ? "Đã khóa tài khoản khách hàng." : "Đã mở khóa tài khoản.", { id: toastId });
      setIsConfirmModalOpen(false);
      setTargetUser(null);
      fetchUsers();
    } catch (error: unknown) {
      toast.error(getApiErrorMessage(error, "Cập nhật thất bại."), { id: toastId });
    }
  };

  const handleExportCSV = () => {
    if (users.length === 0) {
      toast.error("Không có dữ liệu khách hàng để xuất.");
      return;
    }
    const headers = ["ID", "Họ tên", "Email", "Số điện thoại", "Số đơn", "Tổng chi tiêu", "Hạng", "Trạng thái"];
    const rows = users.map(u => [
      u.id,
      `"${u.fullName || u.email}"`,
      `"${u.email}"`,
      `"${u.phone || ''}"`,
      u.orderCount || 0,
      u.totalSpent || 0,
      u.customerTier || 'REGULAR',
      u.isActive ? "Hoạt động" : "Bị khóa"
    ]);
    const csvContent = "\uFEFF" + [headers.join(","), ...rows.map(e => e.join(","))].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `PeakSneaker_KhachHang_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success("Đã xuất danh sách khách hàng thành công!");
  };

  const activeFilterCount = (selectedStatus !== "Tất cả" ? 1 : 0) +
    (selectedTier !== "Tất cả" ? 1 : 0) +
    (selectedLocation !== "Tất cả" ? 1 : 0) +
    (selectedPurchased !== "Tất cả" ? 1 : 0) +
    (searchQuery.trim() ? 1 : 0);

  return (
    <div className="space-y-4">
      {/* Header chuẩn không KPI */}
      <AdminPageHeader
        title="Khách hàng & Chăm sóc"
        description="Quản lý hồ sơ người tiêu dùng, phản hồi yêu cầu liên hệ hỗ trợ và kiểm duyệt đánh giá sản phẩm."
        actions={
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                if (workspaceTab === "contacts") void fetchAdminContacts();
                else if (workspaceTab === "reviews") void fetchModerationReviews();
                else void fetchUsers();
              }}
              disabled={
                (workspaceTab === "customers" && loading) ||
                (workspaceTab === "contacts" && contactsLoading) ||
                (workspaceTab === "reviews" && reviewsLoading)
              }
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${
                  (workspaceTab === "customers" && loading) ||
                  (workspaceTab === "contacts" && contactsLoading) ||
                  (workspaceTab === "reviews" && reviewsLoading)
                    ? "animate-spin"
                    : ""
                }`}
              /> Làm mới
            </button>
            {workspaceTab === "customers" && (
              <button
                onClick={handleExportCSV}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-500"
              >
                <Download className="h-4 w-4" /> Xuất báo cáo
              </button>
            )}
          </div>
        }
      />

      {/* Workspace Tabs (preserving 13-page RBAC under PAGE_CUSTOMERS) */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-white p-1.5 shadow-sm w-fit">
        <button
          type="button"
          onClick={() => {
            setWorkspaceTab("customers");
            setSearchParams({});
          }}
          className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-bold transition ${
            workspaceTab === "customers"
              ? "bg-slate-950 text-white shadow-sm"
              : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          }`}
        >
          <ShoppingBag className="h-3.5 w-3.5" />
          Hồ sơ Khách hàng
        </button>
        <button
          type="button"
          onClick={() => {
            setWorkspaceTab("contacts");
            setSearchParams({ tab: "contacts" });
          }}
          className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-bold transition ${
            workspaceTab === "contacts"
              ? "bg-slate-950 text-white shadow-sm"
              : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          }`}
        >
          <MessageSquare className="h-3.5 w-3.5" />
          Liên hệ & Hỗ trợ
        </button>
        <button
          type="button"
          onClick={() => {
            setWorkspaceTab("reviews");
            setSearchParams({ tab: "reviews" });
          }}
          className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-bold transition ${
            workspaceTab === "reviews"
              ? "bg-slate-950 text-white shadow-sm"
              : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          }`}
        >
          <Star className="h-3.5 w-3.5" />
          Đánh giá & Phản hồi
        </button>
      </div>

      {workspaceTab === "customers" && (
        <>
          {/* Bộ lọc thông minh */}
      <div className="rounded-2xl border border-slate-200/80 bg-white shadow-sm overflow-hidden">
        <AdminFilterHeader
          isOpen={isFilterExpanded}
          onToggle={() => setIsFilterExpanded(!isFilterExpanded)}
          activeCount={activeFilterCount}
          onReset={handleClearFilters}
        />

        {isFilterExpanded && (
          <div className="border-t border-slate-100 p-4 space-y-3">
            {/* Search Input */}
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                placeholder="Tìm theo tên khách hàng, email hoặc số điện thoại..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full h-10 pl-9 pr-4 rounded-xl border border-slate-200 bg-slate-50/50 text-xs text-slate-800 placeholder:text-slate-400 focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition outline-none"
              />
            </div>

            {/* Filter Dropdowns */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">Trạng thái</label>
                <select
                  value={selectedStatus}
                  onChange={(e) => { setSelectedStatus(e.target.value); setPage(0); }}
                  className="w-full h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-700 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                >
                  <option value="Tất cả">Tất cả trạng thái</option>
                  <option value="Hoạt động">Đang hoạt động</option>
                  <option value="Bị khóa">Đang bị khóa</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">Nhóm khách hàng</label>
                <select
                  value={selectedTier}
                  onChange={(e) => { setSelectedTier(e.target.value); setPage(0); }}
                  className="w-full h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-700 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                >
                  <option value="Tất cả">Tất cả nhóm</option>
                  <option value="VIP">Khách hàng VIP</option>
                  <option value="LOYAL">Khách thân thiết</option>
                  <option value="REGULAR">Khách tiêu chuẩn</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">Lịch sử mua</label>
                <select
                  value={selectedPurchased}
                  onChange={(e) => { setSelectedPurchased(e.target.value); setPage(0); }}
                  className="w-full h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-700 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                >
                  <option value="Tất cả">Tất cả lịch sử</option>
                  <option value="Đã mua hàng">Đã phát sinh đơn</option>
                  <option value="Chưa mua">Chưa có đơn hàng</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">Khu vực</label>
                <select
                  value={selectedLocation}
                  onChange={(e) => { setSelectedLocation(e.target.value); setPage(0); }}
                  className="w-full h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-700 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                >
                  <option value="Tất cả">Tất cả khu vực</option>
                  <option value="TP. Hồ Chí Minh">TP. Hồ Chí Minh</option>
                  <option value="Hà Nội">Hà Nội</option>
                  <option value="Đà Nẵng">Đà Nẵng</option>
                  <option value="Cần Thơ">Cần Thơ</option>
                </select>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Bảng danh sách khách hàng (Cột trái) */}
        <div className="lg:col-span-7 xl:col-span-8 bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden flex flex-col">
          <div className="p-4 border-b border-slate-100 flex items-center justify-between">
            <p className="text-xs font-bold text-slate-700">
              Danh sách khách hàng ({totalElements})
            </p>
            <span className="text-[11px] text-slate-400 font-medium">Nhấn vào dòng để xem chi tiết</span>
          </div>

          <div className="overflow-x-auto min-h-[350px]">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-3 w-10 text-center">#</th>
                  <th className="py-3 px-3">Khách hàng</th>
                  <th className="py-3 px-3 hidden sm:table-cell">Số điện thoại</th>
                  <th className="py-3 px-3 text-center">Đơn hàng</th>
                  <th className="py-3 px-3 text-right">Tổng chi tiêu</th>
                  <th className="py-3 px-3 text-center">Trạng thái</th>
                  <th className="py-3 px-3 w-12 text-center">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading && (showLoading || users.length === 0) ? (
                  showLoading ? (
                    <tr>
                      <td colSpan={7} className="py-16 text-center text-slate-400">
                        <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-blue-600" />
                        Đang tải dữ liệu khách hàng...
                      </td>
                    </tr>
                  ) : (
                    <tr>
                      <td colSpan={7} className="py-16" />
                    </tr>
                  )
                ) : users.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-16 text-center text-slate-400">
                      Không tìm thấy khách hàng nào phù hợp với bộ lọc.
                    </td>
                  </tr>
                ) : (
                  users.map((user, idx) => {
                    const isSelected = selectedCustomerId === user.id;
                    const initial = user.fullName ? user.fullName.charAt(0).toUpperCase() : user.email.charAt(0).toUpperCase();
                    return (
                      <tr
                        key={user.id}
                        onClick={() => setSelectedCustomerId(user.id)}
                        className={`cursor-pointer transition-colors ${
                          isSelected ? "bg-blue-50/70 font-medium" : "hover:bg-slate-50/80"
                        }`}
                      >
                        <td className="py-3 px-3 text-center text-slate-400 font-mono text-[11px]">
                          {page * PAGE_SIZE + idx + 1}
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-full bg-slate-900 text-white flex shrink-0 items-center justify-center font-bold text-xs shadow-sm">
                              {initial}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-bold text-slate-900 truncate">
                                  {user.fullName || "Khách vãng lai"}
                                </span>
                                {user.customerTier === "VIP" && (
                                  <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-extrabold bg-purple-100 text-purple-700">
                                    VIP
                                  </span>
                                )}
                                {user.customerTier === "LOYAL" && (
                                  <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-extrabold bg-blue-100 text-blue-700">
                                    Thân thiết
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-slate-400 truncate">{user.email}</p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-3 hidden sm:table-cell text-slate-600 font-mono text-[11px]">
                          {user.phone || <span className="text-slate-300 italic">Chưa có</span>}
                        </td>
                        <td
                          className="py-3 px-3 text-center font-bold text-slate-700"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedCustomerId(user.id);
                            setDetailTab("orders");
                          }}
                          title="Nhấn để xem danh sách đơn hàng của khách này"
                        >
                          <span className="inline-flex items-center justify-center min-w-[24px] h-6 px-1.5 rounded-md bg-slate-100 text-slate-700 hover:bg-blue-100 hover:text-blue-700 transition cursor-pointer">
                            {user.orderCount || 0}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-bold text-slate-900">
                          {formatVND(user.totalSpent)}
                        </td>
                        <td className="py-3 px-3 text-center">
                          {user.isActive ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                              Hoạt động
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                              <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
                              Bị khóa
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-center" onClick={(e) => e.stopPropagation()}>
                          <button
                            onClick={() => {
                              setTargetUser(user);
                              setIsConfirmModalOpen(true);
                            }}
                            className={`p-1.5 rounded-lg border text-xs transition ${
                              user.isActive
                                ? "border-slate-200 text-slate-500 hover:text-rose-600 hover:border-rose-200"
                                : "border-emerald-200 text-emerald-600 hover:bg-emerald-50"
                            }`}
                            title={user.isActive ? "Khóa tài khoản" : "Mở khóa tài khoản"}
                          >
                            {user.isActive ? <Ban className="w-3.5 h-3.5" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="p-3 border-t border-slate-100 bg-white">
            <AdminPagination
              page={page}
              totalPages={totalPages}
              totalElements={totalElements}
              pageSize={PAGE_SIZE}
              visibleCount={users.length}
              itemLabel="khách hàng"
              onPageChange={setPage}
            />
          </div>
        </div>

        {/* Panel Chi tiết Khách hàng (Cột phải) */}
        <div className="lg:col-span-5 xl:col-span-4 sticky top-4">
          <AdminDetailPanel ariaLabel="Chi tiết khách hàng">
            {loadingDetail ? (
              <div className="p-8 text-center text-slate-400">
                <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-blue-600" />
                Đang nạp hồ sơ khách hàng...
              </div>
            ) : !customerDetail ? (
              <AdminDetailEmptyState
                icon={<ShoppingBag className="w-8 h-8 text-blue-600" />}
                title="Chọn một khách hàng"
                description="Nhấn vào khách hàng trong danh sách bên trái để xem hồ sơ, địa chỉ và lịch sử đơn hàng."
              />
            ) : (
              <div className="p-4 space-y-4">
                {/* Header Profile Card */}
                <div className="flex items-center gap-3 p-3 bg-slate-50 rounded-xl border border-slate-100">
                  <div className="w-12 h-12 rounded-full bg-slate-950 text-white flex shrink-0 items-center justify-center font-bold text-base shadow-sm">
                    {customerDetail.fullName ? customerDetail.fullName.charAt(0).toUpperCase() : "U"}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <h4 className="font-bold text-slate-900 text-sm truncate">{customerDetail.fullName}</h4>
                      {customerDetail.customerTier === "VIP" && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-extrabold bg-purple-100 text-purple-700">
                          VIP
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 truncate">{customerDetail.email}</p>
                    <p className="text-[11px] text-slate-600 font-medium truncate mt-0.5">
                      SĐT: {customerDetail.phone || "Chưa cập nhật"}
                    </p>
                    <p className="text-[11px] text-slate-400 flex items-center gap-1 mt-0.5">
                      <MapPin className="w-3 h-3 text-slate-400" />
                      {customerDetail.location}
                    </p>
                  </div>
                </div>

                {/* Quick actions */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setDetailTab("orders")}
                    className={`inline-flex items-center justify-center gap-1.5 h-8 rounded-lg px-3 text-xs font-bold shadow-sm transition ${
                      detailTab === "orders"
                        ? "bg-blue-600 text-white hover:bg-blue-700"
                        : "bg-slate-900 text-white hover:bg-slate-800"
                    }`}
                  >
                    <ShoppingBag className="w-3.5 h-3.5" /> Xem đơn ({customerDetail.orderCount})
                  </button>
                  <button
                    type="button"
                    disabled={sendingVoucher || !customerDetail.isActive}
                    onClick={() => void handleSendPromotionalVoucher(customerDetail.id, customerDetail.email, false)}
                    className="inline-flex items-center justify-center gap-1.5 h-8 rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-50 transition disabled:opacity-50"
                  >
                    {sendingVoucher ? <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" /> : <Send className="w-3.5 h-3.5 text-blue-600" />}
                    Gửi ưu đãi
                  </button>
                </div>

                {/* Tabs */}
                <div className="flex border-b border-slate-200">
                  <button
                    onClick={() => setDetailTab("overview")}
                    className={`py-2 px-3 text-xs font-bold border-b-2 transition ${
                      detailTab === "overview"
                        ? "border-blue-600 text-blue-600"
                        : "border-transparent text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    Tổng quan
                  </button>
                  <button
                    onClick={() => setDetailTab("orders")}
                    className={`py-2 px-3 text-xs font-bold border-b-2 transition ${
                      detailTab === "orders"
                        ? "border-blue-600 text-blue-600"
                        : "border-transparent text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    Đơn hàng ({customerDetail.recentOrders?.length || 0})
                  </button>
                  <button
                    onClick={() => setDetailTab("addresses")}
                    className={`py-2 px-3 text-xs font-bold border-b-2 transition ${
                      detailTab === "addresses"
                        ? "border-blue-600 text-blue-600"
                        : "border-transparent text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    Địa chỉ ({customerDetail.addresses?.length || 0})
                  </button>
                </div>

                {/* Tab content */}
                {detailTab === "overview" && (
                  <div className="space-y-3">
                    {/* Thống kê nhanh */}
                    <div>
                      <h5 className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">Thống kê mua sắm</h5>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-100">
                          <p className="text-[11px] text-slate-400">Đơn hàng</p>
                          <p className="text-base font-extrabold text-slate-900 mt-0.5">{customerDetail.orderCount}</p>
                        </div>
                        <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-100">
                          <p className="text-[11px] text-slate-400">Tổng chi tiêu</p>
                          <p className="text-base font-extrabold text-blue-600 mt-0.5">{formatVND(customerDetail.totalSpent)}</p>
                        </div>
                        <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-100">
                          <p className="text-[11px] text-slate-400">Đánh giá trung bình</p>
                          <p className="text-base font-extrabold text-amber-500 mt-0.5">{customerDetail.averageRating} ⭐</p>
                        </div>
                        <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-100">
                          <p className="text-[11px] text-slate-400">Yêu thích</p>
                          <p className="text-base font-extrabold text-rose-500 mt-0.5">{customerDetail.wishlistCount} SP</p>
                        </div>
                      </div>
                    </div>

                    {/* VIP Reward suggestion card */}
                    {customerDetail.totalSpent >= 20000000 ? (
                      <div className="p-3 bg-purple-50 border border-purple-200 rounded-xl text-xs space-y-1.5">
                        <div className="flex items-center gap-1.5 font-bold text-purple-900">
                          <Award className="w-4 h-4 text-purple-600" />
                          Đặc quyền Khách hàng VIP
                        </div>
                        <p className="text-[11px] text-purple-700">
                          Khách hàng này đã chi tiêu hơn 20.000.000 đ, đủ điều kiện nhận voucher VIP giảm 15% cho đơn tiếp theo.
                        </p>
                        <button
                          type="button"
                          disabled={sendingVoucher || !customerDetail.isActive}
                          onClick={() => void handleSendPromotionalVoucher(customerDetail.id, customerDetail.email, true)}
                          className="mt-1 inline-flex items-center gap-1.5 h-7 px-3 rounded-lg bg-purple-700 text-white font-bold text-[11px] hover:bg-purple-800 transition disabled:opacity-50"
                        >
                          {sendingVoucher && <Loader2 className="w-3 h-3 animate-spin" />}
                          Cấp ưu đãi VIP
                        </button>
                      </div>
                    ) : (
                      <div className="p-3 bg-slate-50 border border-slate-200/80 rounded-xl text-xs text-slate-600">
                        <p className="font-semibold text-slate-800">Tiến độ nâng hạng VIP:</p>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Cần chi tiêu thêm {formatVND(Math.max(0, 20000000 - customerDetail.totalSpent))} để thăng hạng VIP.
                        </p>
                      </div>
                    )}

                    {/* Thông tin tài khoản */}
                    <div>
                      <h5 className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">Thông tin tài khoản</h5>
                      <div className="space-y-1.5 text-xs">
                        <div className="flex justify-between py-1 border-b border-slate-100">
                          <span className="text-slate-400">Ngày tham gia:</span>
                          <span className="font-medium text-slate-700">
                            {new Date(customerDetail.createdAt).toLocaleDateString("vi-VN")}
                          </span>
                        </div>
                        <div className="flex justify-between py-1 border-b border-slate-100">
                          <span className="text-slate-400">Trạng thái:</span>
                          <span className="font-bold text-emerald-600">
                            {customerDetail.isActive ? "Đang hoạt động" : "Bị khóa"}
                          </span>
                        </div>
                        <div className="flex justify-between py-1 border-b border-slate-100">
                          <span className="text-slate-400">Xác thực email:</span>
                          <span className="font-medium text-slate-700">
                            {customerDetail.isVerified ? "Đã xác thực OTP" : "Chưa xác thực"}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Tab Orders */}
                {detailTab === "orders" && (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between pb-1 border-b border-slate-100">
                      <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                        Đơn đã mua ({customerDetail.recentOrders?.length || 0})
                      </span>
                      <Link
                        to={`/admin/orders?query=${encodeURIComponent(customerDetail.email)}`}
                        className="text-[11px] font-bold text-blue-600 hover:underline flex items-center gap-1"
                        title="Mở toàn bộ đơn hàng trong workspace Quản lý Đơn hàng"
                      >
                        Quản lý ở trang Đơn <ExternalLink className="w-3 h-3" />
                      </Link>
                    </div>

                    {customerDetail.recentOrders?.length === 0 ? (
                      <div className="text-center py-8 text-slate-400">
                        <ShoppingBag className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                        <p className="text-xs">Khách hàng chưa có đơn hàng nào.</p>
                      </div>
                    ) : (
                      customerDetail.recentOrders.map((ord) => {
                        const statusMeta = ORDER_STATUS_META[ord.status as keyof typeof ORDER_STATUS_META] || {
                          label: ord.status,
                          badgeClassName: "border-slate-200 bg-slate-50 text-slate-700",
                        };
                        const paymentMeta = PAYMENT_STATUS_META[ord.paymentStatus as keyof typeof PAYMENT_STATUS_META] || {
                          label: ord.paymentStatus || "Chưa xác định",
                          badgeClassName: "border-slate-200 bg-slate-50 text-slate-600",
                        };

                        return (
                          <div
                            key={ord.id}
                            onClick={() => void handleOpenOrderDetail(ord.id)}
                            className="group relative p-3 rounded-xl border border-slate-200/90 bg-white hover:border-blue-500 hover:shadow-md hover:bg-blue-50/20 transition-all cursor-pointer space-y-2"
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                void handleOpenOrderDetail(ord.id);
                              }
                            }}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono font-bold text-blue-600 group-hover:text-blue-700 flex items-center gap-1.5 text-xs">
                                <Package className="w-3.5 h-3.5 text-blue-500" />
                                {ord.orderCode}
                              </span>
                              <span className="font-extrabold text-slate-900 text-xs">
                                {formatVND(ord.finalAmount)}
                              </span>
                            </div>

                            <div className="flex items-center justify-between gap-1.5 text-[11px] text-slate-500">
                              <span>{new Date(ord.createdAt).toLocaleDateString("vi-VN")}</span>
                              <div className="flex items-center gap-1.5">
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${statusMeta.badgeClassName}`}>
                                  {statusMeta.label}
                                </span>
                              </div>
                            </div>

                            <div className="pt-1.5 border-t border-slate-100 flex items-center justify-between text-[11px]">
                              <span className="text-slate-400">
                                {ord.paymentMethod} • <span className={paymentMeta.badgeClassName.includes("emerald") ? "text-emerald-600 font-semibold" : "text-slate-500"}>{paymentMeta.label}</span>
                              </span>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    navigate(`/admin/orders?orderId=${ord.id}`);
                                  }}
                                  title="Mở đơn trong Quản lý Đơn hàng"
                                  className="text-slate-400 hover:text-blue-600 transition p-1 hover:bg-slate-100 rounded"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                </button>
                                <span className="inline-flex items-center gap-1 font-bold text-blue-600 group-hover:translate-x-0.5 transition-transform">
                                  <Eye className="w-3 h-3" /> Xem chi tiết →
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                )}

                {/* Tab Addresses */}
                {detailTab === "addresses" && (
                  <div className="space-y-2">
                    {customerDetail.addresses?.length === 0 ? (
                      <p className="text-xs text-slate-400 text-center py-6">Chưa có sổ địa chỉ nào được lưu.</p>
                    ) : (
                      customerDetail.addresses.map((addr) => (
                        <div key={addr.id} className="p-2.5 rounded-xl border border-slate-200/80 bg-white text-xs space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-slate-900">{addr.recipientName}</span>
                            {addr.isDefault && (
                              <span className="px-1.5 py-0.5 bg-blue-100 text-blue-700 rounded text-[10px] font-bold">
                                Mặc định
                              </span>
                            )}
                          </div>
                          <p className="text-slate-500 font-mono text-[11px]">{addr.phone}</p>
                          <p className="text-slate-600 text-[11px]">
                            {addr.streetDetail}, {addr.wardName}, {addr.districtName}, {addr.provinceName}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            )}
          </AdminDetailPanel>
        </div>
      </div>
        </>
      )}

      {/* Tab 2: Quản lý Liên hệ & Hỗ trợ (Contacts) */}
      {workspaceTab === "contacts" && (
        <div className="rounded-2xl border border-slate-200/80 bg-white shadow-sm overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Danh sách yêu cầu liên hệ ({contactTotalElements})
              </h3>
              <p className="text-xs text-slate-500">
                Bao gồm phản hồi từ trang Liên hệ và đăng ký nhận thông báo khi có hàng.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={contactStatusFilter}
                onChange={(e) => {
                  setContactStatusFilter(e.target.value as "" | ContactStatusType);
                  setContactPage(0);
                }}
                className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 outline-none focus:border-blue-500"
              >
                <option value="">Tất cả trạng thái</option>
                <option value="PENDING">Chờ phản hồi</option>
                <option value="REPLIED">Đã phản hồi</option>
                <option value="CLOSED">Đã đóng</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto min-h-[320px]">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-4">Người gửi</th>
                  <th className="py-3 px-4">Chủ đề & Nội dung</th>
                  <th className="py-3 px-4 w-36">Thời gian</th>
                  <th className="py-3 px-4 w-32 text-center">Trạng thái</th>
                  <th className="py-3 px-4 w-56 text-right">Xử lý</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {contactsLoading && (showContactsLoading || contacts.length === 0) ? (
                  showContactsLoading ? (
                    <tr>
                      <td colSpan={5} className="py-16 text-center text-slate-400">
                        <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-blue-600" />
                        Đang tải yêu cầu liên hệ...
                      </td>
                    </tr>
                  ) : (
                    <tr>
                      <td colSpan={5} className="py-16" />
                    </tr>
                  )
                ) : contacts.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-16 text-center text-slate-400">
                      Chưa có yêu cầu liên hệ nào ở trạng thái này.
                    </td>
                  </tr>
                ) : (
                  contacts.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/70 align-top">
                      <td className="py-3.5 px-4">
                        <p className="font-bold text-slate-900">{c.fullName}</p>
                        <p className="text-[11px] text-slate-500">{c.email}</p>
                        {c.phoneNumber && <p className="text-[11px] font-mono text-slate-500">{c.phoneNumber}</p>}
                      </td>
                      <td className="py-3.5 px-4 max-w-xl">
                        <p className="font-bold text-slate-900">{c.subject}</p>
                        <p className="mt-1 text-slate-600 whitespace-pre-line leading-relaxed">{c.message}</p>
                      </td>
                      <td className="py-3.5 px-4 text-slate-500">
                        {new Date(c.createdAt).toLocaleString("vi-VN")}
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                            c.status === "PENDING" || c.status === "IN_PROGRESS"
                              ? "bg-amber-50 text-amber-700 border-amber-200"
                              : c.status === "REPLIED" || c.status === "RESOLVED"
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                : "bg-slate-100 text-slate-600 border-slate-200"
                          }`}
                        >
                          {c.status === "PENDING" || c.status === "IN_PROGRESS"
                            ? "Chờ phản hồi"
                            : c.status === "REPLIED" || c.status === "RESOLVED"
                              ? "Đã phản hồi"
                              : "Đã đóng"}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setReplyContactTarget(c);
                              setContactReplyDraft("");
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-slate-800"
                          >
                            <Send className="h-3 w-3" /> Phản hồi
                          </button>
                          <a
                            href={`mailto:${c.email}?subject=${encodeURIComponent("Phản hồi từ PeakSneaker: " + c.subject)}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
                          >
                            <Mail className="h-3 w-3" /> Email
                          </a>
                          {c.status !== "REPLIED" && (
                            <button
                              type="button"
                              disabled={updatingContactId === c.id}
                              onClick={() => void handleUpdateContactStatus(c.id, "REPLIED")}
                              className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-blue-700 disabled:opacity-50"
                            >
                              Đã phản hồi
                            </button>
                          )}
                          {c.status !== "CLOSED" && (
                            <button
                              type="button"
                              disabled={updatingContactId === c.id}
                              onClick={() => void handleUpdateContactStatus(c.id, "CLOSED")}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-200 disabled:opacity-50"
                            >
                              Đóng
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="p-3 border-t border-slate-100 bg-white">
            <AdminPagination
              page={contactPage}
              totalPages={contactTotalPages}
              totalElements={contactTotalElements}
              pageSize={PAGE_SIZE}
              visibleCount={contacts.length}
              itemLabel="liên hệ"
              onPageChange={setContactPage}
            />
          </div>
        </div>
      )}

      {/* Tab 3: Đánh giá & Phản hồi khách hàng */}
      {workspaceTab === "reviews" && (
        <div className="rounded-2xl border border-slate-200/80 bg-white shadow-sm overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Đánh giá & Phản hồi khách hàng ({reviewTotalElements})
              </h3>
              <p className="text-xs text-slate-500">
                Nhân sự phụ trách được phép gửi phản hồi chính thức tới khách hàng. Quyền ẩn/khôi phục đánh giá chỉ dành riêng cho Super Admin / Dev.
              </p>
            </div>
            <select
              value={reviewStatusFilter}
              onChange={(e) => {
                setReviewStatusFilter(e.target.value);
                setReviewPage(0);
              }}
              className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 outline-none focus:border-blue-500"
            >
              <option value="ALL">Tất cả trạng thái</option>
              <option value="APPROVED">Đang hiển thị</option>
              <option value="HIDDEN">Đã ẩn</option>
              <option value="REJECTED">Từ chối</option>
            </select>
          </div>

          <div className="overflow-x-auto min-h-[320px]">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-4">Khách hàng</th>
                  <th className="py-3 px-4">Sản phẩm</th>
                  <th className="py-3 px-4 w-24">Điểm sao</th>
                  <th className="py-3 px-4">Nhận xét & Phản hồi cửa hàng</th>
                  <th className="py-3 px-4 w-28 text-center">Hiển thị</th>
                  <th className="py-3 px-4 w-52 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reviewsLoading && (showReviewsLoading || adminReviews.length === 0) ? (
                  showReviewsLoading ? (
                    <tr>
                      <td colSpan={6} className="py-16 text-center text-slate-400">
                        <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-blue-600" />
                        Đang tải đánh giá...
                      </td>
                    </tr>
                  ) : (
                    <tr>
                      <td colSpan={6} className="py-16" />
                    </tr>
                  )
                ) : adminReviews.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-16 text-center text-slate-400">
                      Không có đánh giá nào phù hợp.
                    </td>
                  </tr>
                ) : (
                  adminReviews.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50/70 align-top">
                      <td className="py-3.5 px-4">
                        <p className="font-bold text-slate-900">{r.userName}</p>
                        <p className="text-[11px] text-slate-400">{new Date(r.createdAt).toLocaleDateString("vi-VN")}</p>
                      </td>
                      <td className="py-3.5 px-4">
                        {r.productId ? (
                          <Link
                            to={`/products/${r.productId}`}
                            target="_blank"
                            className="font-bold text-blue-600 hover:underline"
                          >
                            {r.productName || `SP #${r.productId}`}
                          </Link>
                        ) : (
                          <span>{r.productName || "N/A"}</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-bold text-amber-500">
                        {r.rating} ⭐
                      </td>
                      <td className="py-3.5 px-4 max-w-lg space-y-2">
                        <p className="text-slate-700 leading-relaxed">
                          {r.comment || <em className="text-slate-400">Không có nhận xét chữ</em>}
                        </p>
                        {r.imageUrls && r.imageUrls.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {r.imageUrls.map((url, idx) => (
                              <a key={`${r.id}-${idx}`} href={url} target="_blank" rel="noreferrer">
                                <img src={url} alt="" className="h-11 w-11 rounded-md border border-slate-200 object-cover" />
                              </a>
                            ))}
                          </div>
                        )}

                        {r.adminReply && replyingReviewId !== r.id && (
                          <div className="rounded-xl border border-blue-100 bg-blue-50/60 p-2.5 text-[11px] text-slate-700">
                            <div className="flex items-center justify-between gap-2 font-bold text-blue-900 mb-1">
                              <span>{r.repliedBy || "Phản hồi từ PeakSneaker"}</span>
                              {r.repliedAt && (
                                <span className="font-normal text-slate-400">
                                  {new Date(r.repliedAt).toLocaleString("vi-VN")}
                                </span>
                              )}
                            </div>
                            <p className="whitespace-pre-line leading-relaxed">{r.adminReply}</p>
                          </div>
                        )}

                        {replyingReviewId === r.id && (
                          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                            <textarea
                              rows={3}
                              value={replyDraft}
                              onChange={(e) => setReplyDraft(e.target.value)}
                              placeholder="Nhập nội dung phản hồi lịch sự, chuyên nghiệp gửi tới khách hàng..."
                              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 outline-none focus:border-blue-500"
                            />
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setReplyingReviewId(null);
                                  setReplyDraft("");
                                }}
                                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-bold text-slate-600 hover:bg-slate-100"
                              >
                                Hủy
                              </button>
                              <button
                                type="button"
                                disabled={submittingReply}
                                onClick={() => void handleSubmitReviewReply(r.id)}
                                className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-blue-700 disabled:opacity-50"
                              >
                                {submittingReply ? <Loader2 className="h-3 w-3 animate-spin" /> : <Send className="h-3 w-3" />}
                                Lưu phản hồi
                              </button>
                            </div>
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                            r.status === "HIDDEN" || r.status === "REJECTED"
                              ? "bg-rose-50 text-rose-700 border-rose-200"
                              : "bg-emerald-50 text-emerald-700 border-emerald-200"
                          }`}
                        >
                          {r.status === "HIDDEN" ? "Đã ẩn" : r.status === "REJECTED" ? "Từ chối" : "Hiển thị"}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex flex-col items-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleOpenReplyEditor(r)}
                            className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-[11px] font-bold text-blue-700 hover:bg-blue-100"
                          >
                            <MessageSquare className="h-3.5 w-3.5" />
                            {r.adminReply ? "Sửa phản hồi" : "Phản hồi"}
                          </button>

                          {canHideOrRestoreReviews ? (
                            r.status === "HIDDEN" || r.status === "REJECTED" ? (
                              <button
                                type="button"
                                disabled={updatingReviewId === r.id}
                                onClick={() => void handleUpdateReviewStatus(r.id, "APPROVED")}
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" /> Khôi phục
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={updatingReviewId === r.id}
                                onClick={() => void handleUpdateReviewStatus(r.id, "HIDDEN")}
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-[11px] font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                              >
                                <EyeOff className="h-3.5 w-3.5" /> Ẩn đánh giá
                              </button>
                            )
                          ) : (
                            <span
                              className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-400"
                              title="Chỉ Quản trị viên tối cao (Super Admin / Dev) mới có quyền ẩn hoặc khôi phục đánh giá"
                            >
                              <Lock className="h-3 w-3" /> Chỉ Super Admin được ẩn
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="p-3 border-t border-slate-100 bg-white">
            <AdminPagination
              page={reviewPage}
              totalPages={reviewTotalPages}
              totalElements={reviewTotalElements}
              pageSize={PAGE_SIZE}
              visibleCount={adminReviews.length}
              itemLabel="đánh giá"
              onPageChange={setReviewPage}
            />
          </div>
        </div>
      )}

      {/* Confirmation Modal for Ban/Unban */}
      {isConfirmModalOpen && targetUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 backdrop-blur-xs p-4">
          <div className="w-full max-w-md bg-white rounded-2xl p-6 shadow-xl space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              {targetUser.isActive ? "Khóa tài khoản khách hàng?" : "Mở khóa tài khoản khách hàng?"}
            </h3>
            <p className="text-xs text-slate-500">
              Bạn có chắc chắn muốn {targetUser.isActive ? "tạm khóa" : "kích hoạt lại"} tài khoản của{" "}
              <strong>{targetUser.fullName || targetUser.email}</strong> không?
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setIsConfirmModalOpen(false)}
                className="h-9 px-4 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 transition"
              >
                Hủy bỏ
              </button>
              <button
                onClick={handleToggleStatus}
                className={`h-9 px-4 rounded-xl text-xs font-bold text-white transition ${
                  targetUser.isActive ? "bg-rose-600 hover:bg-rose-700" : "bg-emerald-600 hover:bg-emerald-700"
                }`}
              >
                Xác nhận
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Chọn mã & Xác nhận Gửi ưu đãi Voucher (BUG-13) */}
      {voucherModalTarget &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] grid place-items-center bg-slate-950/60 p-4 backdrop-blur-sm"
            onMouseDown={(e) => {
              if (e.currentTarget === e.target && !sendingVoucher) setVoucherModalTarget(null);
            }}
            role="dialog"
            aria-modal="true"
            aria-label="Xác nhận gửi mã ưu đãi"
          >
            <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-slate-200 space-y-4">
              <div>
                <h3 className="text-base font-black text-slate-900">
                  {voucherModalTarget.vipPriority ? "Cấp & Gửi Voucher VIP" : "Gửi mã ưu đãi cho khách hàng"}
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  Email nhận: <strong className="text-slate-800">{voucherModalTarget.email}</strong>
                </p>
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">Chọn mã khuyến mãi đang hoạt động</label>
                {loadingVouchers ? (
                  <div className="flex items-center gap-2 py-2 text-xs text-slate-500">
                    <Loader2 className="h-4 w-4 animate-spin" /> Đang tải danh sách mã hoạt động...
                  </div>
                ) : activeVouchers.length === 0 ? (
                  <p className="rounded-lg bg-amber-50 p-2.5 text-xs text-amber-800">
                    Hiện không có mã khuyến mãi nào đang ở trạng thái hoạt động.
                  </p>
                ) : (
                  <select
                    value={selectedVoucherCode}
                    onChange={(e) => setSelectedVoucherCode(e.target.value)}
                    className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 outline-none focus:border-blue-500"
                  >
                    {activeVouchers.map((v) => (
                      <option key={v.id} value={v.code}>
                        {v.code} — {v.name} ({v.discountType === "PERCENTAGE" ? `-${v.discountValue}%` : `-${formatVND(v.discountValue)}`})
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={sendingVoucher}
                  onClick={() => setVoucherModalTarget(null)}
                  className="h-9 rounded-lg border border-slate-200 px-4 text-xs font-bold text-slate-600 hover:bg-slate-50"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={sendingVoucher || activeVouchers.length === 0}
                  onClick={() => void handleConfirmSendVoucher()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-4 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  {sendingVoucher ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                  Xác nhận gửi Email
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Modal Soạn & Gửi Email Phản hồi Liên hệ trong App (BUG-15) */}
      {replyContactTarget &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] grid place-items-center bg-slate-950/60 p-4 backdrop-blur-sm"
            onMouseDown={(e) => {
              if (e.currentTarget === e.target && !sendingContactReply) setReplyContactTarget(null);
            }}
            role="dialog"
            aria-modal="true"
            aria-label="Phản hồi liên hệ khách hàng"
          >
            <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl border border-slate-200 space-y-4">
              <div>
                <h3 className="text-base font-black text-slate-900">Phản hồi yêu cầu liên hệ</h3>
                <p className="mt-1 text-xs text-slate-500">
                  Khách hàng: <strong className="text-slate-800">{replyContactTarget.fullName}</strong> ({replyContactTarget.email})
                </p>
                <div className="mt-2 rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs text-slate-600">
                  <p className="font-bold text-slate-800">{replyContactTarget.subject}</p>
                  <p className="mt-1 whitespace-pre-line">{replyContactTarget.message}</p>
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">Nội dung phản hồi qua Email</label>
                <textarea
                  rows={4}
                  value={contactReplyDraft}
                  onChange={(e) => setContactReplyDraft(e.target.value)}
                  placeholder="Nhập nội dung giải đáp cho khách hàng..."
                  className="w-full rounded-lg border border-slate-200 p-3 text-xs text-slate-800 outline-none focus:border-blue-500"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={sendingContactReply}
                  onClick={() => setReplyContactTarget(null)}
                  className="h-9 rounded-lg border border-slate-200 px-4 text-xs font-bold text-slate-600 hover:bg-slate-50"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={sendingContactReply || !contactReplyDraft.trim()}
                  onClick={() => void handleSubmitContactReply()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-600 px-4 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {sendingContactReply ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                  Gửi Email & Đánh dấu đã phản hồi
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Modal Xem chi tiết Đơn hàng của Khách */}
      {isOrderDetailModalOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] grid place-items-center bg-slate-950/60 p-4 backdrop-blur-sm animate-in fade-in duration-150"
            onMouseDown={(e) => {
              if (e.currentTarget === e.target) handleCloseOrderDetail();
            }}
            role="dialog"
            aria-modal="true"
            aria-label="Chi tiết đơn hàng"
          >
            <div className="w-full max-w-2xl h-[85vh] max-h-[850px] bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col">
              <AdminOrderDetailPanel
                order={selectedOrderForDetail}
                loading={loadingOrderDetail}
                onClose={handleCloseOrderDetail}
                onManage={() => {
                  if (selectedOrderForDetail) {
                    navigate(`/admin/orders?orderId=${selectedOrderForDetail.id}`);
                  }
                }}
                onDispatchShipment={handleDispatchShipment}
                dispatchingShipment={dispatchingShipment}
              />
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
