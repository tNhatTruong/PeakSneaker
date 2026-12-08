import {
  Search,
  Plus,
  Download,
  ShieldCheck,
  Ban,
  CheckCircle2,
  Lock,
  Key,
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
import AdminFilterHeader from "../../components/admin/AdminFilterHeader";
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

const PAGE_NAME_BY_CODE: Record<string, string> = Object.fromEntries(
  ALL_ADMIN_PAGES.map((p) => [p.code, p.name])
);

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
    description: "Phụ trách tồn kho biến thể, lô hàng FIFO, dự báo nhập hàng, sản phẩm và đổi trả RMA.",
    defaultPages: ["PAGE_DASHBOARD", "PAGE_FORECAST", "PAGE_RETURNS", "PAGE_PRODUCTS", "PAGE_INVENTORY", "PAGE_BATCHES"],
  },
  WAREHOUSE: {
    level: 3,
    levelLabel: "Cấp 3 - Quản lý kho",
    description: "Phụ trách tồn kho biến thể, lô hàng FIFO, dự báo nhập hàng, sản phẩm và đổi trả RMA.",
    defaultPages: ["PAGE_DASHBOARD", "PAGE_FORECAST", "PAGE_RETURNS", "PAGE_PRODUCTS", "PAGE_INVENTORY", "PAGE_BATCHES"],
  },
  ROLE_SALES: {
    level: 3,
    levelLabel: "Cấp 3 - Bán hàng",
    description: "Phụ trách xử lý đơn hàng, đổi trả RMA, khách hàng, sản phẩm và khuyến mãi.",
    defaultPages: ["PAGE_DASHBOARD", "PAGE_ORDERS", "PAGE_RETURNS", "PAGE_PRODUCTS", "PAGE_CUSTOMERS", "PAGE_VOUCHERS"],
  },
  SALES: {
    level: 3,
    levelLabel: "Cấp 3 - Bán hàng",
    description: "Phụ trách xử lý đơn hàng, đổi trả RMA, khách hàng, sản phẩm và khuyến mãi.",
    defaultPages: ["PAGE_DASHBOARD", "PAGE_ORDERS", "PAGE_RETURNS", "PAGE_PRODUCTS", "PAGE_CUSTOMERS", "PAGE_VOUCHERS"],
  },
  ROLE_SUPPORT: {
    level: 3,
    levelLabel: "Cấp 3 - CSKH",
    description: "Phụ trách chăm sóc khách hàng, xử lý đơn hàng, đổi trả RMA và sản phẩm.",
    defaultPages: ["PAGE_DASHBOARD", "PAGE_ORDERS", "PAGE_RETURNS", "PAGE_PRODUCTS", "PAGE_CUSTOMERS"],
  },
  SUPPORT: {
    level: 3,
    levelLabel: "Cấp 3 - CSKH",
    description: "Phụ trách chăm sóc khách hàng, xử lý đơn hàng, đổi trả RMA và sản phẩm.",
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
      return <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold bg-red-100 text-red-700">Quản trị viên</span>;
    case "ROLE_STAFF_MANAGER":
    case "STAFF_MANAGER":
      return <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold bg-purple-100 text-purple-700">Quản lý nhân sự</span>;
    case "ROLE_WAREHOUSE":
    case "WAREHOUSE":
      return <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold bg-blue-100 text-blue-700">Quản lý kho</span>;
    case "ROLE_SALES":
    case "SALES":
      return <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold bg-amber-100 text-amber-700">Nhân viên bán hàng</span>;
    case "ROLE_SUPPORT":
    case "SUPPORT":
      return <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold bg-teal-100 text-teal-700">Nhân viên CSKH</span>;
    case "ROLE_MARKETING":
    case "MARKETING":
      return <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold bg-indigo-100 text-indigo-700">Nhân viên nội dung</span>;
    default:
      return <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold bg-slate-100 text-slate-700">Nhân viên</span>;
  }
};

const getStatusBadge = (status: string) => {
  switch (status) {
    case "ACTIVE":
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
          Hoạt động
        </span>
      );
    case "SUSPENDED":
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
          <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
          Tạm khóa
        </span>
      );
    case "TERMINATED":
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
          <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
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

  // Page access state for current staff
  const [currentSelectedRole, setCurrentSelectedRole] = useState<string>("");
  const [selectedPageCodes, setSelectedPageCodes] = useState<Set<string>>(new Set());
  const [savingPermissions, setSavingPermissions] = useState(false);

  // Filter states
  const [isFilterExpanded, setIsFilterExpanded] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [selectedStatus, setSelectedStatus] = useState<string>("Tất cả");
  const [selectedRole, setSelectedRole] = useState<string>("Tất cả");
  const [selectedDepartment, setSelectedDepartment] = useState<string>("Tất cả");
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
    positionTitle: "Nhân viên kho",
    notes: "",
  }));
  const [createPageCodes, setCreatePageCodes] = useState<Set<string>>(
    () => new Set(ROLE_DEFAULT_PAGES.ROLE_WAREHOUSE.defaultPages)
  );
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
      if (selectedDepartment !== "Tất cả") params.department = selectedDepartment;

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
  }, [debouncedQuery, page, selectedDepartment, selectedRole, selectedStaffId, selectedStatus, sortBy, sortDirection]);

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
      if (isSuperAdminRole(staff.role)) {
        setSelectedPageCodes(new Set(ALL_PAGE_CODES));
      } else {
        const validCodes = (staff.permissions || []).filter((code) => ALL_PAGE_CODES.includes(code));
        setSelectedPageCodes(new Set(validCodes));
      }
    }
  }, [selectedStaffId, staffList]);

  const handleClearFilters = () => {
    setSearchQuery("");
    setSelectedStatus("Tất cả");
    setSelectedRole("Tất cả");
    setSelectedDepartment("Tất cả");
    setSortBy("joinedAt");
    setSortDirection("DESC");
    setPage(0);
    toast.success("Đã đặt lại bộ lọc.");
  };

  const handleRoleDropdownChange = (nextRole: string) => {
    setCurrentSelectedRole(nextRole);
    if (isSuperAdminRole(nextRole)) {
      setSelectedPageCodes(new Set(ALL_PAGE_CODES));
    } else {
      setSelectedPageCodes(new Set(getDefaultPagesForRole(nextRole)));
    }
  };

  const handleTogglePage = (code: string) => {
    setSelectedPageCodes((prev) => {
      const next = new Set(prev);
      if (next.has(code)) {
        next.delete(code);
      } else {
        next.add(code);
      }
      return next;
    });
  };

  const handleToggleCreatePage = (code: string) => {
    setCreatePageCodes((prev) => {
      const next = new Set(prev);
      if (next.has(code)) {
        next.delete(code);
      } else {
        next.add(code);
      }
      return next;
    });
  };

  const handleUseRoleDefaults = () => {
    const defaults = getDefaultPagesForRole(currentSelectedRole);
    setSelectedPageCodes(new Set(defaults));
    toast.success("Đã chọn bộ trang mặc định theo vai trò.");
  };

  const handleSaveRoleAndPermissions = async () => {
    if (!selectedStaff) return;
    setSavingPermissions(true);
    const toastId = toast.loading("Đang lưu phân quyền truy cập trang...");
    try {
      if (currentSelectedRole !== selectedStaff.role) {
        await AdminStaffService.updateStaffRole(selectedStaff.id, currentSelectedRole);
      }
      if (!isSuperAdminRole(currentSelectedRole)) {
        await AdminStaffService.updateStaffPermissions(selectedStaff.id, Array.from(selectedPageCodes));
      }
      toast.success("Đã lưu phân quyền trang thành công!", { id: toastId });
      await fetchStaffList();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Lưu phân quyền thất bại."), { id: toastId });
    } finally {
      setSavingPermissions(false);
    }
  };

  const handleToggleStaffStatus = async (staff: StaffResponse) => {
    const nextStatus = staff.staffStatus === "ACTIVE" ? "SUSPENDED" : "ACTIVE";
    const toastId = toast.loading("Đang cập nhật trạng thái...");
    try {
      await AdminStaffService.updateStaffStatus(staff.id, nextStatus);
      toast.success(nextStatus === "ACTIVE" ? "Đã mở khóa nhân viên." : "Đã tạm khóa nhân viên.", { id: toastId });
      void fetchStaffList();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Cập nhật thất bại."), { id: toastId });
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (createForm.password.length < 10) {
      toast.error("Mật khẩu nhân viên phải từ 10 ký tự trở lên (gồm chữ hoa, thường, số và ký tự đặc biệt).");
      return;
    }
    setSubmittingCreate(true);
    const toastId = toast.loading("Đang thêm nhân viên mới...");
    try {
      await AdminStaffService.createStaff({
        ...createForm,
        customPermissions: Array.from(createPageCodes),
      });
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
        positionTitle: "Nhân viên kho",
        notes: "",
      });
      setCreatePageCodes(new Set(getDefaultPagesForRole("ROLE_WAREHOUSE")));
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
    const headers = ["ID", "Họ tên", "Email", "Số điện thoại", "Vai trò", "Phòng ban", "Chức danh", "Số trang được cấp", "Trạng thái", "Ngày tham gia"];
    const rows = staffList.map((s) => [
      s.id,
      `"${s.fullName}"`,
      `"${s.email}"`,
      `"${s.phone || ""}"`,
      `"${s.roleName}"`,
      `"${s.departmentName}"`,
      `"${s.positionTitle}"`,
      isSuperAdminRole(s.role) ? ALL_PAGE_CODES.length : (s.permissions || []).length,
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
    (selectedDepartment !== "Tất cả" ? 1 : 0) +
    (searchQuery.trim() ? 1 : 0);

  const selectedIsSuperAdmin = isSuperAdminRole(selectedStaff?.role);
  const selectedIsSelf =
    !!selectedStaff && !!currentUser?.email && selectedStaff.email.toLowerCase() === currentUser.email.toLowerCase();
  const isEditingLocked = selectedIsSuperAdmin || selectedIsSelf;

  return (
    <div className="space-y-4">
      <AdminPageHeader
        title="Nhân sự & Phân quyền"
        description="Quản lý tài khoản nhân viên và cấp quyền truy cập theo từng trang quản trị."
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
          <ShieldCheck className="w-4 h-4" /> Vai trò & Trang mặc định
        </button>
        <Link
          to="/admin/audit-logs"
          className="py-3 px-4 text-xs font-bold border-b-2 border-transparent text-slate-500 hover:text-slate-800 transition flex items-center gap-2"
        >
          <Key className="w-4 h-4" /> Nhật ký hoạt động
        </Link>
      </div>

      {activeMainTab === "staff_list" && (
        <>
          {/* Bộ lọc tìm kiếm */}
          <div className="rounded-2xl border border-slate-200/80 bg-white shadow-sm overflow-hidden">
            <AdminFilterHeader
              isOpen={isFilterExpanded}
              onToggle={() => setIsFilterExpanded(!isFilterExpanded)}
              activeCount={activeFilterCount}
              onReset={handleClearFilters}
            />

            {isFilterExpanded && (
              <div className="border-t border-slate-100 p-4 space-y-3">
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

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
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
                    <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">Phòng ban</label>
                    <select
                      value={selectedDepartment}
                      onChange={(e) => { setSelectedDepartment(e.target.value); setPage(0); }}
                      className="w-full h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-700 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                    >
                      <option value="Tất cả">Tất cả phòng ban</option>
                      <option value="BAN_GIAM_DOC">Ban giám đốc</option>
                      <option value="KHO_VAN">Kho vận</option>
                      <option value="BAN_HANG">Bán hàng</option>
                      <option value="CSKH">Chăm sóc khách hàng</option>
                      <option value="MARKETING">Marketing</option>
                      <option value="TAI_CHINH">Tài chính</option>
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
                      <option value="department_ASC">Theo phòng ban</option>
                    </select>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 2-Column Workspace */}
          <div className="grid grid-cols-1 2xl:grid-cols-12 gap-5 items-start">
            {/* Bảng nhân viên (Cột trái) */}
            <div className="2xl:col-span-7 bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden flex flex-col">
              <div className="p-4 border-b border-slate-100 flex items-center justify-between">
                <p className="text-xs font-bold text-slate-700">
                  Danh sách nhân viên ({totalElements})
                </p>
                <span className="text-[11px] text-slate-400 font-medium">Nhấn vào dòng để chọn trang truy cập</span>
              </div>

              <div className="overflow-x-auto min-h-[350px]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                      <th className="py-3 px-3 w-10 text-center">#</th>
                      <th className="py-3 px-3">Nhân viên</th>
                      <th className="py-3 px-3">Vai trò</th>
                      <th className="py-3 px-3 hidden sm:table-cell">Trang được cấp</th>
                      <th className="py-3 px-3 text-center">Trạng thái</th>
                      <th className="py-3 px-3 hidden md:table-cell">Ngày tạo</th>
                      <th className="py-3 px-3 w-12 text-center">Khóa</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {loading && (showLoading || staffList.length === 0) ? (
                      showLoading ? (
                        <tr>
                          <td colSpan={7} className="py-16 text-center text-slate-400">
                            <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-blue-600" />
                            Đang tải danh sách nhân viên...
                          </td>
                        </tr>
                      ) : (
                        <tr>
                          <td colSpan={7} className="py-16" />
                        </tr>
                      )
                    ) : staffList.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-16 text-center text-slate-400">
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
                        const pageCount = staffIsSuper
                          ? ALL_PAGE_CODES.length
                          : (staff.permissions || []).filter((c) => ALL_PAGE_CODES.includes(c)).length;

                        return (
                          <tr
                            key={staff.id}
                            onClick={() => setSelectedStaffId(staff.id)}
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
                                  <p className="font-bold text-slate-900 truncate">{staff.fullName}</p>
                                  <p className="text-[11px] text-slate-400 truncate">{staff.email}</p>
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-3">{getRoleBadge(staff.role)}</td>
                            <td className="py-3 px-3 hidden sm:table-cell">
                              <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700">
                                {pageCount}/{ALL_PAGE_CODES.length} trang
                              </span>
                            </td>
                            <td className="py-3 px-3 text-center">{getStatusBadge(staff.staffStatus)}</td>
                            <td className="py-3 px-3 hidden md:table-cell text-slate-400 text-[11px]">
                              {new Date(staff.createdAt).toLocaleDateString("vi-VN")}
                            </td>
                            <td className="py-3 px-3 text-center" onClick={(e) => e.stopPropagation()}>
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

            {/* Panel Chi tiết & Phân quyền Trang (Cột phải) */}
            <div className="2xl:col-span-5 sticky top-4">
              <AdminDetailPanel ariaLabel="Thông tin & Phân quyền trang cho nhân viên">
                {!selectedStaff ? (
                  <AdminDetailEmptyState
                    icon={<ShieldCheck className="w-8 h-8 text-blue-600" />}
                    title="Chọn một nhân viên"
                    description="Nhấn vào nhân viên trong bảng bên trái để bật/tắt các trang quản trị được phép truy cập."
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
                          {selectedStaff.positionTitle} • {selectedStaff.departmentName}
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
                        Phân quyền trang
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

                    {/* Tab Phân quyền trang */}
                    {detailTab === "roles_perms" && (
                      <div className="space-y-3.5">
                        {/* Vai trò công tác */}
                        <div className="p-3 bg-slate-50/80 border border-slate-200 rounded-xl space-y-2">
                          <div className="flex items-center justify-between">
                            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                              Vai trò công tác
                            </label>
                            <span className="text-[10px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-blue-100 text-blue-700">
                              {ROLE_DEFAULT_PAGES[currentSelectedRole]?.levelLabel || "Nhân sự"}
                            </span>
                          </div>
                          <div className="flex gap-2">
                            <select
                              value={currentSelectedRole}
                              onChange={(e) => handleRoleDropdownChange(e.target.value)}
                              disabled={isEditingLocked}
                              className="flex-1 h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-800 font-medium outline-none focus:border-blue-500 disabled:bg-slate-100 disabled:text-slate-500"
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
                            {!isEditingLocked && !isSuperAdminRole(currentSelectedRole) && (
                              <button
                                type="button"
                                onClick={handleUseRoleDefaults}
                                className="px-2.5 h-9 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-700 hover:bg-slate-100 transition whitespace-nowrap"
                                title="Chọn lại các trang mặc định của vai trò này"
                              >
                                Mặc định
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Danh sách 13 Trang Quản Trị */}
                        <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <div>
                              <p className="text-xs font-bold text-slate-900">
                                Các trang được phép truy cập ({selectedPageCodes.size}/{ALL_PAGE_CODES.length})
                              </p>
                              <p className="text-[11px] text-slate-500 mt-0.5">
                                Được truy cập trang nào sẽ sử dụng toàn bộ tính năng trong trang đó.
                              </p>
                            </div>
                            {!isEditingLocked && !isSuperAdminRole(currentSelectedRole) && (
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => setSelectedPageCodes(new Set(ALL_PAGE_CODES))}
                                  className="px-2 py-1 rounded border border-slate-200 text-[10px] font-bold text-slate-600 hover:bg-slate-50 transition"
                                >
                                  Chọn hết
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setSelectedPageCodes(new Set())}
                                  className="px-2 py-1 rounded border border-slate-200 text-[10px] font-bold text-slate-600 hover:bg-slate-50 transition"
                                >
                                  Bỏ hết
                                </button>
                              </div>
                            )}
                          </div>

                          <div className="space-y-3 max-h-[380px] overflow-y-auto pr-1">
                            {ADMIN_PAGE_GROUPS.map((group) => (
                              <div key={group.key} className="space-y-1.5">
                                <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 px-1">
                                  {group.label}
                                </p>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                  {group.pages.map((pageItem) => {
                                    const Icon = pageItem.icon;
                                    const checked =
                                      isSuperAdminRole(currentSelectedRole) || selectedPageCodes.has(pageItem.code);
                                    const disabled = isEditingLocked || isSuperAdminRole(currentSelectedRole);

                                    return (
                                      <label
                                        key={pageItem.code}
                                        className={`flex items-center gap-2.5 rounded-lg border px-2.5 py-2 text-xs transition ${
                                          disabled ? "cursor-not-allowed opacity-80" : "cursor-pointer"
                                        } ${
                                          checked
                                            ? "border-blue-200 bg-blue-50/60 text-slate-900"
                                            : "border-slate-200/80 bg-white text-slate-600 hover:bg-slate-50"
                                        }`}
                                      >
                                        <input
                                          type="checkbox"
                                          checked={checked}
                                          disabled={disabled}
                                          onChange={() => handleTogglePage(pageItem.code)}
                                          className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                                        />
                                        <Icon className={`h-3.5 w-3.5 shrink-0 ${checked ? "text-blue-600" : "text-slate-400"}`} />
                                        <span className="font-semibold truncate">{pageItem.name}</span>
                                      </label>
                                    );
                                  })}
                                </div>
                              </div>
                            ))}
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
                            <span>Bạn không thể tự thay đổi phân quyền trang của chính mình.</span>
                          </div>
                        ) : (
                          <button
                            onClick={handleSaveRoleAndPermissions}
                            disabled={savingPermissions}
                            className="w-full h-9 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-sm shadow-blue-950/20 transition flex items-center justify-center gap-1.5"
                          >
                            {savingPermissions ? <Loader2 className="w-4 h-4 animate-spin" /> : "Lưu phân quyền"}
                          </button>
                        )}
                      </div>
                    )}

                    {/* Tab Hồ sơ nhân sự */}
                    {detailTab === "info" && (
                      <div className="space-y-3 text-xs">
                        <div className="p-3 bg-slate-50 rounded-xl space-y-2">
                          <div className="flex justify-between py-1 border-b border-slate-100">
                            <span className="text-slate-500">Phòng ban:</span>
                            <span className="font-bold text-slate-800">{selectedStaff.departmentName}</span>
                          </div>
                          <div className="flex justify-between py-1 border-b border-slate-100">
                            <span className="text-slate-500">Chức vụ:</span>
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

      {/* Tab 2: Vai trò & Trang mặc định */}
      {activeMainTab === "roles_permissions" && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {roles.map((r) => {
            const roleConfig = ROLE_DEFAULT_PAGES[r.code];
            const pageCodes =
              r.permissions && r.permissions.length > 0
                ? r.permissions.filter((c) => ALL_PAGE_CODES.includes(c))
                : roleConfig?.defaultPages || [];

            return (
              <div
                key={r.id}
                className="p-5 bg-white rounded-2xl border border-slate-200/80 shadow-sm space-y-4 flex flex-col justify-between"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="px-2 py-0.5 rounded text-[10px] font-extrabold uppercase bg-blue-50 text-blue-700 border border-blue-200">
                      {roleConfig?.levelLabel || `Cấp bậc ${r.hierarchyLevel}`}
                    </span>
                    {r.isSystem && <span className="text-[10px] text-slate-400 font-semibold">Vai trò mẫu</span>}
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-900 text-sm">{r.name}</h4>
                    <p className="text-[11px] text-slate-400 font-mono mt-0.5">{r.code}</p>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">{roleConfig?.description || r.description}</p>
                </div>

                <div className="space-y-2 pt-3 border-t border-slate-100 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-700 flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      Trang truy cập mặc định:
                    </span>
                    <span className="text-[10px] font-bold text-emerald-600">
                      {pageCodes.length}/{ALL_PAGE_CODES.length} trang
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {pageCodes.map((code) => (
                      <span
                        key={code}
                        className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/70"
                      >
                        {PAGE_NAME_BY_CODE[code] || code}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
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
                        setCreatePageCodes(new Set(getDefaultPagesForRole(nextRole)));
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
                      Phòng ban <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={createForm.department}
                      onChange={(e) => setCreateForm({ ...createForm, department: e.target.value })}
                      className="w-full h-9 rounded-lg border border-slate-200 px-2 outline-none focus:border-blue-500 bg-white"
                    >
                      <option value="KHO_VAN">Kho vận</option>
                      <option value="BAN_HANG">Bán hàng</option>
                      <option value="CSKH">Chăm sóc khách hàng</option>
                      <option value="MARKETING">Marketing</option>
                      <option value="TAI_CHINH">Tài chính</option>
                      <option value="BAN_GIAM_DOC">Ban giám đốc</option>
                    </select>
                  </div>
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

                {/* Chọn trang truy cập ngay khi tạo nhân viên */}
                <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                      Trang được phép truy cập ({createPageCodes.size}/{ALL_PAGE_CODES.length})
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setCreatePageCodes(new Set(ALL_PAGE_CODES))}
                        className="text-[10px] font-bold text-blue-600 hover:underline"
                      >
                        Chọn hết
                      </button>
                      <button
                        type="button"
                        onClick={() => setCreatePageCodes(new Set())}
                        className="text-[10px] font-bold text-slate-500 hover:underline"
                      >
                        Bỏ hết
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    {ALL_ADMIN_PAGES.map((p) => {
                      const checked = createPageCodes.has(p.code);
                      return (
                        <label
                          key={p.code}
                          className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 cursor-pointer transition ${
                            checked
                              ? "border-blue-200 bg-white text-slate-900"
                              : "border-slate-200/70 bg-white/60 text-slate-500"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => handleToggleCreatePage(p.code)}
                            className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                          />
                          <span className="text-[11px] font-semibold truncate">{p.name}</span>
                        </label>
                      );
                    })}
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
