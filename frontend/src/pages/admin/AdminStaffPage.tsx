import {
  Search,
  Plus,
  Download,
  ShieldCheck,
  Ban,
  CheckCircle2,
  Lock,
  Users,
  Layers,
  ShoppingBag,
  Package,
  LayoutDashboard,
  Tags,
  RefreshCw,
  Loader2,
  TrendingUp,
  RotateCcw,
  Boxes,
  FolderTree,
  Ticket,
  History,
  type LucideIcon,
} from "lucide-react";
import { isAxiosError } from "axios";
import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import {
  AdminStaffService,
  type StaffResponse,
  type RoleResponse,
  type CreateStaffRequest,
  type AdminStaffQueryParams,
} from "../../services/admin/adminStaffService";
import { useAuth } from "../../context/AuthContext";
import { useDelayedLoading } from "../../hooks/useDelayedLoading";
import toast from "react-hot-toast";
import AdminPageHeader from "../../components/admin/AdminPageHeader";
import AdminStickyFilter from "../../components/admin/AdminStickyFilter";
import { AdminDetailEmptyState, AdminDetailPanel } from "../../components/admin/AdminDetailPanel";
import AdminPagination from "../../components/admin/AdminPagination";

const PAGE_SIZE = 10;

const getApiErrorMessage = (error: unknown, fallback: string): string => {
  if (!isAxiosError<{ message?: string }>(error)) return fallback;
  return error.response?.data?.message || fallback;
};

interface AdminPagePermissionDef {
  code: string;
  name: string;
  path: string;
  group: string;
  icon: LucideIcon;
}

const ADMIN_PAGE_GROUPS: { key: string; label: string; pages: AdminPagePermissionDef[] }[] = [
  {
    key: "WORKSPACE",
    label: "Bàn làm việc & Dự báo",
    pages: [
      { code: "PAGE_DASHBOARD", name: "Tổng quan", path: "/admin/dashboard", group: "WORKSPACE", icon: LayoutDashboard },
      { code: "PAGE_FORECAST", name: "Dự báo & Cảnh báo", path: "/admin/forecast", group: "WORKSPACE", icon: TrendingUp },
    ],
  },
  {
    key: "OPERATIONS",
    label: "Đơn hàng & Vận hành",
    pages: [
      { code: "PAGE_ORDERS", name: "Đơn hàng", path: "/admin/orders", group: "OPERATIONS", icon: Package },
      { code: "PAGE_RETURNS", name: "Đổi trả hàng", path: "/admin/returns", group: "OPERATIONS", icon: RotateCcw },
    ],
  },
  {
    key: "CATALOG_INVENTORY",
    label: "Sản phẩm & Kho vận",
    pages: [
      { code: "PAGE_PRODUCTS", name: "Sản phẩm", path: "/admin/products", group: "CATALOG_INVENTORY", icon: ShoppingBag },
      { code: "PAGE_INVENTORY", name: "Tồn kho & Biến thể", path: "/admin/inventory", group: "CATALOG_INVENTORY", icon: Layers },
      { code: "PAGE_BATCHES", name: "Lô hàng & Truy xuất", path: "/admin/batches", group: "CATALOG_INVENTORY", icon: Boxes },
      { code: "PAGE_CATEGORIES", name: "Danh mục", path: "/admin/categories", group: "CATALOG_INVENTORY", icon: FolderTree },
      { code: "PAGE_BRANDS", name: "Thương hiệu", path: "/admin/brands", group: "CATALOG_INVENTORY", icon: Tags },
    ],
  },
  {
    key: "BUSINESS_SYSTEM",
    label: "Kinh doanh & Hệ thống",
    pages: [
      { code: "PAGE_CUSTOMERS", name: "Khách hàng", path: "/admin/customers", group: "BUSINESS_SYSTEM", icon: Users },
      { code: "PAGE_STAFF", name: "Nhân sự & Phân quyền", path: "/admin/staff", group: "BUSINESS_SYSTEM", icon: ShieldCheck },
      { code: "PAGE_VOUCHERS", name: "Khuyến mãi", path: "/admin/vouchers", group: "BUSINESS_SYSTEM", icon: Ticket },
      { code: "PAGE_AUDIT_LOGS", name: "Nhật ký Hoạt động", path: "/admin/audit-logs", group: "BUSINESS_SYSTEM", icon: History },
    ],
  },
];

const ALL_ADMIN_PAGES: AdminPagePermissionDef[] = ADMIN_PAGE_GROUPS.flatMap((g) => g.pages);
const ALL_PAGE_CODES: string[] = ALL_ADMIN_PAGES.map((p) => p.code);

const ROLE_DEFAULT_PAGES: Record<string, {
  level: number;
  levelLabel: string;
  description: string;
  defaultPages: string[];
}> = {
  ROLE_SUPER_ADMIN: {
    level: 1,
    levelLabel: "Cấp 1 - Quản trị viên",
    description: "Toàn quyền truy cập tất cả 13 trang quản trị và sử dụng mọi tính năng hệ thống.",
    defaultPages: ALL_PAGE_CODES,
  },
  SUPER_ADMIN: {
    level: 1,
    levelLabel: "Cấp 1 - Quản trị viên",
    description: "Toàn quyền truy cập tất cả 13 trang quản trị và sử dụng mọi tính năng hệ thống.",
    defaultPages: ALL_PAGE_CODES,
  },
  ROLE_STAFF_MANAGER: {
    level: 2,
    levelLabel: "Cấp 2 - Quản lý nhân sự",
    description: "Phụ trách quản lý hồ sơ nhân sự, phân quyền truy cập trang, khách hàng và nhật ký hoạt động.",
    defaultPages: ["PAGE_DASHBOARD", "PAGE_CUSTOMERS", "PAGE_STAFF", "PAGE_AUDIT_LOGS"],
  },
  STAFF_MANAGER: {
    level: 2,
    levelLabel: "Cấp 2 - Quản lý nhân sự",
    description: "Phụ trách quản lý hồ sơ nhân sự, phân quyền truy cập trang, khách hàng và nhật ký hoạt động.",
    defaultPages: ["PAGE_DASHBOARD", "PAGE_CUSTOMERS", "PAGE_STAFF", "PAGE_AUDIT_LOGS"],
  },
  ROLE_WAREHOUSE: {
    level: 3,
    levelLabel: "Cấp 3 - Quản lý kho",
    description: "Phụ trách tồn kho biến thể, lô hàng nhập, dự báo nhập hàng, sản phẩm và đổi trả hàng.",
    defaultPages: ["PAGE_DASHBOARD", "PAGE_FORECAST", "PAGE_RETURNS", "PAGE_PRODUCTS", "PAGE_INVENTORY", "PAGE_BATCHES"],
  },
  WAREHOUSE: {
    level: 3,
    levelLabel: "Cấp 3 - Quản lý kho",
    description: "Phụ trách tồn kho biến thể, lô hàng nhập, dự báo nhập hàng, sản phẩm và đổi trả hàng.",
    defaultPages: ["PAGE_DASHBOARD", "PAGE_FORECAST", "PAGE_RETURNS", "PAGE_PRODUCTS", "PAGE_INVENTORY", "PAGE_BATCHES"],
  },
  ROLE_SALES: {
    level: 3,
    levelLabel: "Cấp 3 - Bán hàng",
    description: "Phụ trách xử lý đơn hàng, đổi trả hàng, khách hàng, sản phẩm và khuyến mãi.",
    defaultPages: ["PAGE_DASHBOARD", "PAGE_ORDERS", "PAGE_RETURNS", "PAGE_PRODUCTS", "PAGE_CUSTOMERS", "PAGE_VOUCHERS"],
  },
  SALES: {
    level: 3,
    levelLabel: "Cấp 3 - Bán hàng",
    description: "Phụ trách xử lý đơn hàng, đổi trả hàng, khách hàng, sản phẩm và khuyến mãi.",
    defaultPages: ["PAGE_DASHBOARD", "PAGE_ORDERS", "PAGE_RETURNS", "PAGE_PRODUCTS", "PAGE_CUSTOMERS", "PAGE_VOUCHERS"],
  },
  ROLE_SUPPORT: {
    level: 3,
    levelLabel: "Cấp 3 - CSKH",
    description: "Phụ trách chăm sóc khách hàng, xử lý đơn hàng, đổi trả hàng và sản phẩm.",
    defaultPages: ["PAGE_DASHBOARD", "PAGE_ORDERS", "PAGE_RETURNS", "PAGE_PRODUCTS", "PAGE_CUSTOMERS"],
  },
  SUPPORT: {
    level: 3,
    levelLabel: "Cấp 3 - CSKH",
    description: "Phụ trách chăm sóc khách hàng, xử lý đơn hàng, đổi trả hàng và sản phẩm.",
    defaultPages: ["PAGE_DASHBOARD", "PAGE_ORDERS", "PAGE_RETURNS", "PAGE_PRODUCTS", "PAGE_CUSTOMERS"],
  },
  ROLE_MARKETING: {
    level: 3,
    levelLabel: "Cấp 3 - Nội dung & Tiếp thị",
    description: "Phụ trách quản lý sản phẩm, danh mục, thương hiệu và các chương trình khuyến mãi.",
    defaultPages: ["PAGE_DASHBOARD", "PAGE_PRODUCTS", "PAGE_CATEGORIES", "PAGE_BRANDS", "PAGE_VOUCHERS"],
  },
  MARKETING: {
    level: 3,
    levelLabel: "Cấp 3 - Nội dung & Tiếp thị",
    description: "Phụ trách quản lý sản phẩm, danh mục, thương hiệu và các chương trình khuyến mãi.",
    defaultPages: ["PAGE_DASHBOARD", "PAGE_PRODUCTS", "PAGE_CATEGORIES", "PAGE_BRANDS", "PAGE_VOUCHERS"],
  },
};

const isSuperAdminRole = (role?: string | null) =>
  role === "ROLE_SUPER_ADMIN" || role === "SUPER_ADMIN" || role === "ROLE_ADMIN" || role === "ADMIN";

const generateStrongStaffPassword = (): string => {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnopqrstuvwxyz";
  const digits = "23456789";
  const symbols = "@#$!%*?&";
  const all = upper + lower + digits + symbols;
  const pick = (pool: string) => pool[Math.floor(Math.random() * pool.length)];
  const chars = [pick(upper), pick(lower), pick(digits), pick(symbols)];
  for (let i = 0; i < 8; i++) chars.push(pick(all));
  return chars.sort(() => Math.random() - 0.5).join("");
};

// Map role to style
const getRoleBadge = (role: string) => {
  switch (role) {
    case "ROLE_SUPER_ADMIN":
    case "SUPER_ADMIN":
      return <span className="inline-flex whitespace-nowrap items-center px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-red-100 text-red-700">Quản trị viên</span>;
    case "ROLE_STAFF_MANAGER":
    case "STAFF_MANAGER":
      return <span className="inline-flex whitespace-nowrap items-center px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-purple-100 text-purple-700">Quản lý nhân sự</span>;
    case "ROLE_WAREHOUSE":
    case "WAREHOUSE":
      return <span className="inline-flex whitespace-nowrap items-center px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-blue-100 text-blue-700">Quản lý kho</span>;
    case "ROLE_SALES":
    case "SALES":
      return <span className="inline-flex whitespace-nowrap items-center px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-amber-100 text-amber-700">Nhân viên bán hàng</span>;
    case "ROLE_SUPPORT":
    case "SUPPORT":
      return <span className="inline-flex whitespace-nowrap items-center px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-teal-100 text-teal-700">Nhân viên CSKH</span>;
    case "ROLE_MARKETING":
    case "MARKETING":
      return <span className="inline-flex whitespace-nowrap items-center px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-indigo-100 text-indigo-700">Nhân viên nội dung</span>;
    default:
      return <span className="inline-flex whitespace-nowrap items-center px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-slate-100 text-slate-700">Nhân viên</span>;
  }
};

const getStatusBadge = (status: string) => {
  switch (status) {
    case "ACTIVE":
      return (
        <span className="inline-flex whitespace-nowrap items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
          <span className="w-1.5 h-1.5 shrink-0 rounded-full bg-emerald-500"></span>
          Hoạt động
        </span>
      );
    case "SUSPENDED":
      return (
        <span className="inline-flex whitespace-nowrap items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
          <span className="w-1.5 h-1.5 shrink-0 rounded-full bg-amber-500"></span>
          Tạm khóa
        </span>
      );
    case "TERMINATED":
      return (
        <span className="inline-flex whitespace-nowrap items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
          <span className="w-1.5 h-1.5 shrink-0 rounded-full bg-rose-500"></span>
          Đã nghỉ
        </span>
      );
    default:
      return null;
  }
};

export default function AdminStaffPage() {
  const { user: currentUser } = useAuth();
  const actorIsSuperAdmin = isSuperAdminRole(currentUser?.role);

  const [activeMainTab, setActiveMainTab] = useState<"staff_list" | "roles_permissions">("staff_list");
  const [staffList, setStaffList] = useState<StaffResponse[]>([]);
  const [roles, setRoles] = useState<RoleResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const showLoading = useDelayedLoading(loading);

  // Selected staff in detail panel
  const [selectedStaffId, setSelectedStaffId] = useState<number | null>(null);
  const [selectedStaff, setSelectedStaff] = useState<StaffResponse | null>(null);
  const [detailTab, setDetailTab] = useState<"info" | "roles_perms" | "activity">("roles_perms");

  // Role state for current staff
  const [currentSelectedRole, setCurrentSelectedRole] = useState<string>("");
  const [savingRole, setSavingRole] = useState(false);

  // Filter states
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [selectedStatus, setSelectedStatus] = useState<string>("Tất cả");
  const [selectedRole, setSelectedRole] = useState<string>("Tất cả");
  const [sortBy, setSortBy] = useState<string>("joinedAt");
  const [sortDirection, setSortDirection] = useState<string>("DESC");

  // Pagination
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [totalElements, setTotalElements] = useState(0);

  // Create Staff Modal
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [showCreatePassword, setShowCreatePassword] = useState(false);
  const [createForm, setCreateForm] = useState<CreateStaffRequest>(() => ({
    email: "",
    password: generateStrongStaffPassword(),
    firstName: "",
    lastName: "",
    phone: "",
    role: "ROLE_WAREHOUSE",
    department: "KHO_VAN",
    positionTitle: "Quản lý kho",
    notes: "",
  }));
  const [submittingCreate, setSubmittingCreate] = useState(false);

  // Debounce search
  useEffect(() => {
    const handler = setTimeout(() => setDebouncedQuery(searchQuery), 400);
    return () => clearTimeout(handler);
  }, [searchQuery]);

  // Load roles once
  useEffect(() => {
    AdminStaffService.getAllRoles()
      .then((r) => {
        setRoles(r.filter((roleItem) => roleItem.code !== "ROLE_CUSTOMER"));
      })
      .catch((err) => {
        toast.error(getApiErrorMessage(err, "Không thể nạp danh mục vai trò."));
      });
  }, []);

  const getDefaultPagesForRole = useCallback(
    (roleCode: string): string[] => {
      const fromServer = roles.find((r) => r.code === roleCode)?.permissions;
      if (fromServer && fromServer.length > 0) {
        return fromServer.filter((code) => ALL_PAGE_CODES.includes(code));
      }
      return ROLE_DEFAULT_PAGES[roleCode]?.defaultPages || [];
    },
    [roles]
  );

  const fetchStaffList = useCallback(async () => {
    setLoading(true);
    try {
      const params: AdminStaffQueryParams = {
        page,
        size: PAGE_SIZE,
        sortBy,
        sortDirection,
      };
      if (debouncedQuery.trim()) params.query = debouncedQuery.trim();
      if (selectedStatus !== "Tất cả") params.status = selectedStatus;
      if (selectedRole !== "Tất cả") params.role = selectedRole;

      const res = await AdminStaffService.getStaffList(params);
      if (res && res.items) {
        setStaffList(res.items);
        setTotalPages(res.totalPages);
        setTotalElements(res.totalElements);

        if (res.items.length > 0 && selectedStaffId === null) {
          setSelectedStaffId(res.items[0].id);
        }
      }
    } catch (error: unknown) {
      toast.error(getApiErrorMessage(error, "Không thể tải danh sách nhân viên."));
    } finally {
      setLoading(false);
    }
  }, [debouncedQuery, page, selectedRole, selectedStaffId, selectedStatus, sortBy, sortDirection]);

  useEffect(() => {
    void fetchStaffList();
  }, [fetchStaffList]);

  // Sync local state when selected staff changes
  useEffect(() => {
    if (!selectedStaffId) {
      setSelectedStaff(null);
      return;
    }
    const staff = staffList.find((s) => s.id === selectedStaffId);
    if (staff) {
      setSelectedStaff(staff);
      setCurrentSelectedRole(staff.role);
    }
  }, [selectedStaffId, staffList]);

  const handleClearFilters = () => {
    setSearchQuery("");
    setSelectedStatus("Tất cả");
    setSelectedRole("Tất cả");
    setSortBy("joinedAt");
    setSortDirection("DESC");
    setPage(0);
    toast.success("Đã đặt lại bộ lọc.");
  };

  // SD-19.1. Thực hiện thao tác quản trị nhân sự
  const handleSaveRole = async () => {
    if (!selectedStaff || currentSelectedRole === selectedStaff.role) return;
    setSavingRole(true);
    const toastId = toast.loading("Đang cập nhật vai trò nhân viên...");
    try {
      // SD-19.2. POST / PUT /api/v1/admin/staff
      await AdminStaffService.updateStaffRole(selectedStaff.id, currentSelectedRole);
      toast.success("Đã cập nhật vai trò thành công!", { id: toastId });
      // SD-19.15. Hiển thị hồ sơ / vai trò / trạng thái mới
      await fetchStaffList();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Cập nhật vai trò thất bại."), { id: toastId });
    } finally {
      setSavingRole(false);
    }
  };

  // SD-19.1. Thực hiện thao tác quản trị nhân sự
  const handleToggleStaffStatus = async (staff: StaffResponse) => {
    const nextStatus = staff.staffStatus === "ACTIVE" ? "SUSPENDED" : "ACTIVE";
    const toastId = toast.loading("Đang cập nhật trạng thái...");
    try {
      // SD-19.2. POST / PUT /api/v1/admin/staff
      await AdminStaffService.updateStaffStatus(staff.id, nextStatus);
      toast.success(nextStatus === "ACTIVE" ? "Đã mở khóa nhân viên." : "Đã tạm khóa nhân viên.", { id: toastId });
      // SD-19.15. Hiển thị hồ sơ / vai trò / trạng thái mới
      void fetchStaffList();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Cập nhật thất bại."), { id: toastId });
    }
  };

  // SD-19.1. Thực hiện thao tác quản trị nhân sự
  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (createForm.password.length < 10) {
      toast.error("Mật khẩu nhân viên phải từ 10 ký tự trở lên (gồm chữ hoa, thường, số và ký tự đặc biệt).");
      return;
    }
    setSubmittingCreate(true);
    const toastId = toast.loading("Đang thêm nhân viên mới...");
    try {
      // SD-19.2. POST / PUT /api/v1/admin/staff
      await AdminStaffService.createStaff(createForm);
      toast.success("Thêm nhân viên mới thành công!", { id: toastId });
      setIsCreateModalOpen(false);
      setCreateForm({
        email: "",
        password: generateStrongStaffPassword(),
        firstName: "",
        lastName: "",
        phone: "",
        role: "ROLE_WAREHOUSE",
        department: "KHO_VAN",
        positionTitle: "Quản lý kho",
        notes: "",
      });
      // SD-19.15. Hiển thị hồ sơ / vai trò / trạng thái mới
      void fetchStaffList();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Thêm nhân viên thất bại."), { id: toastId });
    } finally {
      setSubmittingCreate(false);
    }
  };

  const handleExportCSV = () => {
    if (staffList.length === 0) {
      toast.error("Không có dữ liệu nhân viên để xuất.");
      return;
    }
    const headers = ["ID", "Họ tên", "Email", "Số điện thoại", "Vai trò", "Chức danh", "Trạng thái", "Ngày tham gia"];
    const rows = staffList.map((s) => [
      s.id,
      `"${s.fullName}"`,
      `"${s.email}"`,
      `"${s.phone || ""}"`,
      `"${s.roleName}"`,
      `"${s.positionTitle}"`,
      s.staffStatus,
      new Date(s.joinedAt).toLocaleDateString("vi-VN"),
    ]);
    const csvContent = "\uFEFF" + [headers.join(","), ...rows.map((e) => e.join(","))].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `PeakSneaker_NhanSu_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success("Đã xuất danh sách nhân viên thành công!");
  };

  const activeFilterCount =
    (selectedStatus !== "Tất cả" ? 1 : 0) +
    (selectedRole !== "Tất cả" ? 1 : 0) +
    (searchQuery.trim() ? 1 : 0);

  const selectedIsSuperAdmin = isSuperAdminRole(selectedStaff?.role);
  const selectedIsSelf =
    !!selectedStaff && !!currentUser?.email && selectedStaff.email.toLowerCase() === currentUser.email.toLowerCase();
  const isEditingLocked = selectedIsSuperAdmin || selectedIsSelf;

  return (
    <div className="space-y-4">
      <AdminPageHeader
        title="Nhân sự & Phân quyền"
        description="Quản lý tài khoản nhân viên và phân công vai trò quản trị."
        actions={
          <div className="flex items-center gap-2">
            <button
              onClick={() => void fetchStaffList()}
              disabled={loading}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 shadow-sm transition hover:bg-slate-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Làm mới
            </button>
            <button
              onClick={handleExportCSV}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-500"
            >
              <Download className="h-4 w-4" /> Xuất danh sách
            </button>
            <button
              onClick={() => setIsCreateModalOpen(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-950 px-3.5 text-xs font-bold text-white shadow-sm transition hover:bg-slate-800"
            >
              <Plus className="h-4 w-4" /> Thêm nhân viên
            </button>
          </div>
        }
      />

      {/* Main Tabs */}
      <div className="flex border-b border-slate-200 bg-white rounded-t-2xl px-4 pt-2">
        <button
          onClick={() => setActiveMainTab("staff_list")}
          className={`py-3 px-4 text-xs font-bold border-b-2 transition flex items-center gap-2 ${
            activeMainTab === "staff_list"
              ? "border-blue-600 text-blue-600"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          <Users className="w-4 h-4" /> Danh sách nhân viên
        </button>
        <button
          onClick={() => setActiveMainTab("roles_permissions")}
          className={`py-3 px-4 text-xs font-bold border-b-2 transition flex items-center gap-2 ${
            activeMainTab === "roles_permissions"
              ? "border-blue-600 text-blue-600"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          <ShieldCheck className="w-4 h-4" /> Vai trò
        </button>
      </div>

      {activeMainTab === "staff_list" && (
        <>
          {/* Bộ lọc tìm kiếm */}
          <AdminStickyFilter
            activeCount={activeFilterCount}
            onReset={handleClearFilters}
          >
              <div className="p-4 space-y-3">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Tìm tên, email, vai trò, chức danh nhân viên..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full h-10 pl-9 pr-4 rounded-xl border border-slate-200 bg-slate-50/50 text-xs text-slate-800 placeholder:text-slate-400 focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">Trạng thái</label>
                    <select
                      value={selectedStatus}
                      onChange={(e) => { setSelectedStatus(e.target.value); setPage(0); }}
                      className="w-full h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-700 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                    >
                      <option value="Tất cả">Tất cả trạng thái</option>
                      <option value="ACTIVE">Hoạt động</option>
                      <option value="SUSPENDED">Tạm khóa</option>
                      <option value="TERMINATED">Đã nghỉ</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">Vai trò</label>
                    <select
                      value={selectedRole}
                      onChange={(e) => { setSelectedRole(e.target.value); setPage(0); }}
                      className="w-full h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-700 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                    >
                      <option value="Tất cả">Tất cả vai trò</option>
                      <option value="ROLE_SUPER_ADMIN">Quản trị viên cấp cao</option>
                      <option value="ROLE_STAFF_MANAGER">Quản lý nhân sự</option>
                      <option value="ROLE_WAREHOUSE">Quản lý kho</option>
                      <option value="ROLE_SALES">Nhân viên bán hàng</option>
                      <option value="ROLE_SUPPORT">Nhân viên CSKH</option>
                      <option value="ROLE_MARKETING">Nhân viên nội dung</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">Sắp xếp</label>
                    <select
                      value={`${sortBy}_${sortDirection}`}
                      onChange={(e) => {
                        const [by, dir] = e.target.value.split("_");
                        setSortBy(by);
                        setSortDirection(dir);
                        setPage(0);
                      }}
                      className="w-full h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-700 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                    >
                      <option value="joinedAt_DESC">Mới nhất</option>
                      <option value="joinedAt_ASC">Cũ nhất</option>
                    </select>
                  </div>
                </div>
              </div>
          </AdminStickyFilter>

          {/* 2-Column Workspace */}
          <div className="grid grid-cols-1 2xl:grid-cols-12 gap-5 items-start">
            {/* Bảng nhân viên (Cột trái) */}
            <div className="2xl:col-span-7 bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden flex flex-col">
              <div className="p-4 border-b border-slate-100 flex items-center justify-between">
                <p className="text-xs font-bold text-slate-700">
                  Danh sách nhân viên ({totalElements})
                </p>
                <span className="text-[11px] text-slate-400 font-medium">Nhấn vào dòng để xem hồ sơ & vai trò</span>
              </div>

              <div className="overflow-x-auto min-h-[350px]">
                <table className="w-full min-w-[660px] text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                      <th className="py-3 px-3 w-10 text-center whitespace-nowrap">#</th>
                      <th className="py-3 px-3 whitespace-nowrap">Nhân viên</th>
                      <th className="py-3 px-3 whitespace-nowrap">Vai trò</th>
                      <th className="py-3 px-3 text-center whitespace-nowrap">Trạng thái</th>
                      <th className="py-3 px-3 hidden md:table-cell whitespace-nowrap">Ngày tạo</th>
                      <th className="py-3 px-3 w-14 text-center whitespace-nowrap">Khóa</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {loading && (showLoading || staffList.length === 0) ? (
                      showLoading ? (
                        <tr>
                          <td colSpan={6} className="py-16 text-center text-slate-400">
                            <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-blue-600" />
                            Đang tải danh sách nhân viên...
                          </td>
                        </tr>
                      ) : (
                        <tr>
                          <td colSpan={6} className="py-16" />
                        </tr>
                      )
                    ) : staffList.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-16 text-center text-slate-400">
                          Không tìm thấy nhân viên nào phù hợp.
                        </td>
                      </tr>
                    ) : (
                      staffList.map((staff, idx) => {
                        const isSelected = selectedStaffId === staff.id;
                        const initial = staff.fullName
                          ? staff.fullName.charAt(0).toUpperCase()
                          : staff.email.charAt(0).toUpperCase();
                        const staffIsSuper = isSuperAdminRole(staff.role);

                        return (
                          <tr
                            key={staff.id}
                            onClick={() => setSelectedStaffId(staff.id)}
                            className={`cursor-pointer transition-colors ${
                              isSelected ? "bg-blue-50/70 font-medium" : "hover:bg-slate-50/80"
                            }`}
                          >
                            <td className="py-3 px-3 text-center text-slate-400 font-mono text-[11px] whitespace-nowrap">
                              {page * PAGE_SIZE + idx + 1}
                            </td>
                            <td className="py-3 px-3">
                              <div className="flex items-center gap-2.5 min-w-[180px]">
                                <div className="w-8 h-8 rounded-full bg-slate-900 text-white flex shrink-0 items-center justify-center font-bold text-xs shadow-sm">
                                  {initial}
                                </div>
                                <div className="min-w-0">
                                  <p className="font-bold text-slate-900 truncate">{staff.fullName}</p>
                                  <p className="text-[11px] text-slate-400 truncate">{staff.email}</p>
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-3 whitespace-nowrap">{getRoleBadge(staff.role)}</td>
                            <td className="py-3 px-3 text-center whitespace-nowrap">{getStatusBadge(staff.staffStatus)}</td>
                            <td className="py-3 px-3 hidden md:table-cell text-slate-400 text-[11px] whitespace-nowrap">
                              {new Date(staff.createdAt).toLocaleDateString("vi-VN")}
                            </td>
                            <td className="py-3 px-3 text-center whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                              {!staffIsSuper &&
                              staff.email.toLowerCase() !== (currentUser?.email || "").toLowerCase() ? (
                                <button
                                  onClick={() => handleToggleStaffStatus(staff)}
                                  className={`p-1.5 rounded-lg border text-xs transition ${
                                    staff.staffStatus === "ACTIVE"
                                      ? "border-slate-200 text-slate-500 hover:text-rose-600 hover:border-rose-200"
                                      : "border-emerald-200 text-emerald-600 hover:bg-emerald-50"
                                  }`}
                                  title={staff.staffStatus === "ACTIVE" ? "Tạm khóa nhân viên" : "Mở khóa nhân viên"}
                                >
                                  {staff.staffStatus === "ACTIVE" ? (
                                    <Ban className="w-3.5 h-3.5" />
                                  ) : (
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              ) : (
                                <span
                                  title={
                                    staffIsSuper
                                      ? "Tài khoản quản trị tối cao không thể khóa"
                                      : "Không thể tự khóa tài khoản đang đăng nhập"
                                  }
                                >
                                  <Lock className="w-3.5 h-3.5 text-slate-300 mx-auto" />
                                </span>
                              )}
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
                  visibleCount={staffList.length}
                  itemLabel="nhân viên"
                  onPageChange={setPage}
                />
              </div>
            </div>

            {/* Panel Chi tiết & Vai trò (Cột phải) */}
            <div className="2xl:col-span-5 2xl:sticky 2xl:top-14">
              <AdminDetailPanel ariaLabel="Thông tin & Vai trò nhân viên" className="2xl:top-14 2xl:max-h-[calc(100dvh-9rem)]">
                {!selectedStaff ? (
                  <AdminDetailEmptyState
                    icon={<ShieldCheck className="w-8 h-8 text-blue-600" />}
                    title="Chọn một nhân viên"
                    description="Nhấn vào nhân viên trong bảng bên trái để xem hồ sơ và điều chỉnh vai trò."
                  />
                ) : (
                  <div className="p-4 space-y-4">
                    {/* Header Staff Card */}
                    <div className="flex items-center gap-3 p-3 bg-slate-50 rounded-xl border border-slate-100">
                      <div className="w-12 h-12 rounded-full bg-slate-900 text-white flex shrink-0 items-center justify-center font-bold text-base shadow-sm">
                        {selectedStaff.fullName ? selectedStaff.fullName.charAt(0).toUpperCase() : "NV"}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <h4 className="font-bold text-slate-900 text-sm truncate">{selectedStaff.fullName}</h4>
                          {getStatusBadge(selectedStaff.staffStatus)}
                        </div>
                        <p className="text-xs text-slate-500 truncate">{selectedStaff.email}</p>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          {selectedStaff.positionTitle}
                        </p>
                      </div>
                    </div>

                    {/* Sub-tabs */}
                    <div className="flex border-b border-slate-200">
                      <button
                        onClick={() => setDetailTab("roles_perms")}
                        className={`py-2 px-3 text-xs font-bold border-b-2 transition ${
                          detailTab === "roles_perms"
                            ? "border-blue-600 text-blue-600"
                            : "border-transparent text-slate-500 hover:text-slate-800"
                        }`}
                      >
                        Vai trò
                      </button>
                      <button
                        onClick={() => setDetailTab("info")}
                        className={`py-2 px-3 text-xs font-bold border-b-2 transition ${
                          detailTab === "info"
                            ? "border-blue-600 text-blue-600"
                            : "border-transparent text-slate-500 hover:text-slate-800"
                        }`}
                      >
                        Hồ sơ nhân sự
                      </button>
                      <button
                        onClick={() => setDetailTab("activity")}
                        className={`py-2 px-3 text-xs font-bold border-b-2 transition ${
                          detailTab === "activity"
                            ? "border-blue-600 text-blue-600"
                            : "border-transparent text-slate-500 hover:text-slate-800"
                        }`}
                      >
                        Lịch sử thao tác
                      </button>
                    </div>

                    {/* Tab Vai trò */}
                    {detailTab === "roles_perms" && (() => {
                      const previewCodes = isSuperAdminRole(currentSelectedRole)
                        ? ALL_PAGE_CODES
                        : getDefaultPagesForRole(currentSelectedRole);
                      const previewPages = ALL_ADMIN_PAGES.filter((p) => previewCodes.includes(p.code));
                      const hasRoleChanged = currentSelectedRole !== selectedStaff.role;

                      return (
                        <div className="space-y-3.5">
                          <div className="p-3 bg-slate-50/80 border border-slate-200 rounded-xl space-y-2">
                            <div className="flex items-center justify-between">
                              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                                Vai trò công tác
                              </label>
                              <span className="text-[10px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-blue-100 text-blue-700">
                                {ROLE_DEFAULT_PAGES[currentSelectedRole]?.levelLabel || "Nhân sự"}
                              </span>
                            </div>
                            <select
                              value={currentSelectedRole}
                              onChange={(e) => setCurrentSelectedRole(e.target.value)}
                              disabled={isEditingLocked}
                              className="w-full h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-800 font-medium outline-none focus:border-blue-500 disabled:bg-slate-100 disabled:text-slate-500"
                            >
                              {(selectedIsSuperAdmin || actorIsSuperAdmin) && (
                                <option value="ROLE_SUPER_ADMIN">Quản trị viên cấp cao</option>
                              )}
                              <option value="ROLE_STAFF_MANAGER">Quản lý nhân sự & Vận hành</option>
                              <option value="ROLE_WAREHOUSE">Quản lý kho & Vận chuyển</option>
                              <option value="ROLE_SALES">Nhân viên bán hàng & Đơn hàng</option>
                              <option value="ROLE_SUPPORT">Nhân viên CSKH & Đổi trả</option>
                              <option value="ROLE_MARKETING">Nhân viên nội dung & Tiếp thị</option>
                            </select>
                          </div>

                          <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2.5">
                            <div className="flex items-center justify-between">
                              <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                                Phạm vi quản trị
                              </p>
                              <span className="text-[11px] font-bold text-slate-700">
                                {previewPages.length}/{ALL_PAGE_CODES.length} trang
                              </span>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {previewPages.map((pageItem) => {
                                const PageIcon = pageItem.icon;
                                return (
                                  <span
                                    key={pageItem.code}
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700"
                                  >
                                    <PageIcon className="h-3 w-3 shrink-0 text-slate-500" />
                                    {pageItem.name}
                                  </span>
                                );
                              })}
                            </div>
                          </div>

                          {selectedIsSuperAdmin ? (
                            <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-[11px] font-semibold text-amber-800 flex items-center gap-2">
                              <Lock className="w-3.5 h-3.5 shrink-0" />
                              <span>Quản trị viên cấp cao luôn có toàn quyền truy cập cả 13 trang hệ thống.</span>
                            </div>
                          ) : selectedIsSelf ? (
                            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] font-semibold text-slate-600 flex items-center gap-2">
                              <Lock className="w-3.5 h-3.5 shrink-0" />
                              <span>Bạn không thể tự thay đổi vai trò của chính mình.</span>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void handleSaveRole()}
                              disabled={savingRole || !hasRoleChanged}
                              className="w-full h-9 rounded-xl bg-slate-950 hover:bg-slate-800 text-white font-bold text-xs transition flex items-center justify-center gap-1.5 disabled:opacity-40"
                            >
                              {savingRole ? <Loader2 className="w-4 h-4 animate-spin" /> : "Lưu thay đổi vai trò"}
                            </button>
                          )}
                        </div>
                      );
                    })()}

                    {/* Tab Hồ sơ nhân sự */}
                    {detailTab === "info" && (
                      <div className="space-y-3 text-xs">
                        <div className="p-3 bg-slate-50 rounded-xl space-y-2">
                          <div className="flex justify-between py-1 border-b border-slate-100">
                            <span className="text-slate-500">Chức danh:</span>
                            <span className="font-bold text-slate-800">{selectedStaff.positionTitle}</span>
                          </div>
                          <div className="flex justify-between py-1 border-b border-slate-100">
                            <span className="text-slate-500">Số điện thoại:</span>
                            <span className="font-mono text-slate-800">{selectedStaff.phone || "Chưa cập nhật"}</span>
                          </div>
                          <div className="flex justify-between py-1 border-b border-slate-100">
                            <span className="text-slate-500">Ngày vào làm:</span>
                            <span className="font-medium text-slate-700">
                              {new Date(selectedStaff.joinedAt).toLocaleDateString("vi-VN")}
                            </span>
                          </div>
                          <div className="pt-1">
                            <span className="text-slate-500 block mb-1">Ghi chú quản lý:</span>
                            <p className="text-slate-700 italic bg-white p-2 rounded border border-slate-200">
                              {selectedStaff.notes || "Không có ghi chú thêm."}
                            </p>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Tab Lịch sử thao tác */}
                    {detailTab === "activity" && (
                      <div className="space-y-3 text-xs">
                        <div className="p-3 bg-slate-50 rounded-xl text-center space-y-2">
                          <p className="text-slate-600">Xem toàn bộ lịch sử thao tác của nhân viên này trên hệ thống.</p>
                          <Link
                            to={`/admin/audit-logs?performedBy=${encodeURIComponent(selectedStaff.email)}`}
                            className="inline-flex items-center gap-1.5 h-8 px-4 rounded-lg bg-slate-900 text-white font-bold text-xs hover:bg-slate-800 transition"
                          >
                            Mở Nhật ký hoạt động
                          </Link>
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

      {/* Tab 2: Vai trò */}
      {activeMainTab === "roles_permissions" && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {roles.map((r) => {
            const roleConfig = ROLE_DEFAULT_PAGES[r.code];
            const pageCodes =
              r.permissions && r.permissions.length > 0
                ? r.permissions.filter((c) => ALL_PAGE_CODES.includes(c))
                : roleConfig?.defaultPages || [];
            const assignedPages = ALL_ADMIN_PAGES.filter((p) => pageCodes.includes(p.code));

            return (
              <article
                key={r.id}
                className="flex flex-col rounded-2xl border border-slate-200/90 bg-white shadow-xs overflow-hidden transition hover:border-slate-300"
              >
                <div className="p-5 pb-4 space-y-3 border-b border-slate-100 bg-slate-50/40">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center rounded-md bg-slate-900 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-white">
                      {roleConfig?.levelLabel || `Cấp ${r.hierarchyLevel}`}
                    </span>
                    <span className="inline-flex items-center rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
                      {assignedPages.length}/{ALL_PAGE_CODES.length} trang
                    </span>
                  </div>
                  <div>
                    <h4 className="text-base font-black text-slate-950">{r.name}</h4>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                      {roleConfig?.description || r.description}
                    </p>
                  </div>
                </div>

                <div className="flex-1 p-5 pt-4 space-y-2.5">
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                    Phạm vi quản trị
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {assignedPages.map((pageItem) => {
                      const PageIcon = pageItem.icon;
                      return (
                        <span
                          key={pageItem.code}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700"
                        >
                          <PageIcon className="h-3 w-3 shrink-0 text-slate-500" />
                          {pageItem.name}
                        </span>
                      );
                    })}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Modal Thêm Nhân Viên Mới */}
      {isCreateModalOpen &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 backdrop-blur-xs p-4">
            <div className="w-full max-w-xl bg-white rounded-2xl p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Plus className="w-5 h-5 text-blue-600" /> Thêm nhân viên mới
                </h3>
                <button
                  onClick={() => setIsCreateModalOpen(false)}
                  className="text-slate-400 hover:text-slate-600 text-lg"
                >
                  &times;
                </button>
              </div>

              <form onSubmit={handleCreateSubmit} className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Họ <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="VD: Nguyễn Thị"
                      value={createForm.firstName}
                      onChange={(e) => setCreateForm({ ...createForm, firstName: e.target.value })}
                      className="w-full h-9 rounded-lg border border-slate-200 px-3 outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Tên <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="VD: Mai"
                      value={createForm.lastName}
                      onChange={(e) => setCreateForm({ ...createForm, lastName: e.target.value })}
                      className="w-full h-9 rounded-lg border border-slate-200 px-3 outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Email công việc <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="VD: mai.nt@peaksneaker.com"
                    value={createForm.email}
                    onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                    className="w-full h-9 rounded-lg border border-slate-200 px-3 outline-none focus:border-blue-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                        Mật khẩu ban đầu <span className="text-rose-500">*</span>
                      </label>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setShowCreatePassword((v) => !v)}
                          className="text-[10px] font-bold text-slate-500 hover:text-slate-800"
                        >
                          {showCreatePassword ? "Ẩn" : "Hiện"}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const pwd = generateStrongStaffPassword();
                            setCreateForm((prev) => ({ ...prev, password: pwd }));
                            setShowCreatePassword(true);
                          }}
                          className="text-[10px] font-bold text-blue-600 hover:underline"
                        >
                          Tạo ngẫu nhiên
                        </button>
                      </div>
                    </div>
                    <input
                      type={showCreatePassword ? "text" : "password"}
                      required
                      value={createForm.password}
                      onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })}
                      className="w-full h-9 rounded-lg border border-slate-200 px-3 font-mono text-xs outline-none focus:border-blue-500"
                    />
                    <p className="text-[10px] text-slate-500 mt-1">
                      Tối thiểu 10 ký tự, gồm chữ hoa, thường, số và ký tự đặc biệt.
                    </p>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Số điện thoại
                    </label>
                    <input
                      type="text"
                      placeholder="VD: 0912345678"
                      value={createForm.phone}
                      onChange={(e) => setCreateForm({ ...createForm, phone: e.target.value })}
                      className="w-full h-9 rounded-lg border border-slate-200 px-3 outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Vai trò <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={createForm.role}
                      onChange={(e) => {
                        const nextRole = e.target.value;
                        const roleDefaults: Record<string, { department: string; positionTitle: string }> = {
                          ROLE_WAREHOUSE: { department: "KHO_VAN", positionTitle: "Quản lý kho" },
                          ROLE_SALES: { department: "BAN_HANG", positionTitle: "Nhân viên bán hàng" },
                          ROLE_SUPPORT: { department: "CSKH", positionTitle: "Chuyên viên CSKH" },
                          ROLE_MARKETING: { department: "MARKETING", positionTitle: "Chuyên viên nội dung" },
                          ROLE_STAFF_MANAGER: { department: "BAN_GIAM_DOC", positionTitle: "Quản lý nhân sự" },
                        };
                        const defaults = roleDefaults[nextRole];
                        setCreateForm((prev) => ({
                          ...prev,
                          role: nextRole,
                          ...(defaults ? defaults : {}),
                        }));
                      }}
                      className="w-full h-9 rounded-lg border border-slate-200 px-2 outline-none focus:border-blue-500 bg-white"
                    >
                      <option value="ROLE_WAREHOUSE">Quản lý kho</option>
                      <option value="ROLE_SALES">Nhân viên bán hàng</option>
                      <option value="ROLE_SUPPORT">Nhân viên CSKH</option>
                      <option value="ROLE_MARKETING">Nhân viên nội dung</option>
                      <option value="ROLE_STAFF_MANAGER">Quản lý nhân sự</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Chức danh <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="VD: Quản lý kho, Chuyên viên bán hàng..."
                      value={createForm.positionTitle}
                      onChange={(e) => setCreateForm({ ...createForm, positionTitle: e.target.value })}
                      className="w-full h-9 rounded-lg border border-slate-200 px-3 outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Ghi chú
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Ghi chú phân công công việc..."
                    value={createForm.notes}
                    onChange={(e) => setCreateForm({ ...createForm, notes: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 p-2.5 outline-none focus:border-blue-500"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setIsCreateModalOpen(false)}
                    className="h-9 px-4 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 transition"
                  >
                    Hủy bỏ
                  </button>
                  <button
                    type="submit"
                    disabled={submittingCreate}
                    className="h-9 px-5 rounded-xl bg-slate-950 text-xs font-bold text-white hover:bg-slate-800 transition flex items-center gap-1.5"
                  >
                    {submittingCreate ? <Loader2 className="w-4 h-4 animate-spin" /> : "Tạo tài khoản nhân viên"}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
