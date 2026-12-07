import { Link, Outlet, useLocation, Navigate } from "react-router-dom";
import {
  LayoutDashboard,
  Package,
  Users,
  Tags,
  ShoppingBag,
  Layers,
  Ticket,
  Bell,
  LogOut,
  Menu,
  FolderTree,
  RotateCcw,
  Boxes,
  TrendingUp,
  Search,
  ExternalLink,
  ShieldCheck,
  History,
  ShieldAlert,
  MessageSquare,
  AlertTriangle,
  type LucideIcon,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { useDelayedLoading } from "../../hooks/useDelayedLoading";
import { isStaffOrAdminRole, getRoleDisplayName } from "../../services/authService";
import apiClient from "../../services/api";
import logo from "../../assets/logo.png";

interface OperationalNotificationItem {
  id: string;
  title: string;
  subtitle: string;
  count: number;
  path: string;
  tone: "amber" | "rose" | "blue" | "emerald";
}

interface AdminNavItem {
  name: string;
  path: string;
  icon: LucideIcon;
  roles?: string[]; // Danh sách vai trò mặc định (dự phòng khi phiên đăng nhập cũ chưa có mảng permissions)
  pagePermission: string; // Mã quyền truy cập trang (1 trang = 1 quyền, vào trang là dùng trọn vẹn tính năng)
}

interface AdminNavGroup {
  label: string;
  items: AdminNavItem[];
}

export default function AdminLayout() {
  const [isSidebarOpen, setSidebarOpen] = useState(false);
  const [quickQuery, setQuickQuery] = useState("");
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [notifItems, setNotifItems] = useState<OperationalNotificationItem[]>([]);
  const [notifLoading, setNotifLoading] = useState(false);
  const notifRef = useRef<HTMLDivElement | null>(null);
  const location = useLocation();
  const { user, isAuthenticated, isLoading, logout } = useAuth();
  const showAuthLoading = useDelayedLoading(isLoading);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
        setIsNotifOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    const desktopMedia = window.matchMedia("(min-width: 1280px)");
    const handleViewportChange = (event: MediaQueryListEvent | MediaQueryList) => {
      if (event.matches) setSidebarOpen(false);
    };

    handleViewportChange(desktopMedia);
    desktopMedia.addEventListener("change", handleViewportChange);
    return () => desktopMedia.removeEventListener("change", handleViewportChange);
  }, []);

  const isStaffOrAdmin = isStaffOrAdminRole(user?.role);
  const userRole = (user?.role || "").trim().toUpperCase();

  const isRoleAllowedForItem = (item: AdminNavItem): boolean => {
    if (!userRole) return false;
    // Super Admin & Admin có toàn quyền truy cập tất cả 13 trang
    if (
      userRole === "ROLE_SUPER_ADMIN" ||
      userRole === "SUPER_ADMIN" ||
      userRole === "ROLE_ADMIN" ||
      userRole === "ADMIN"
    ) {
      return true;
    }
    // Đối chiếu trực tiếp theo danh sách trang được phép truy cập từ Backend
    if (Array.isArray(user?.permissions)) {
      return user.permissions.includes(item.pagePermission);
    }
    if (!item.roles || item.roles.length === 0) return true;
    return item.roles.some((r) => {
      const rUpper = r.trim().toUpperCase();
      return rUpper === userRole || `ROLE_${rUpper}` === userRole || rUpper === `ROLE_${userRole}`;
    });
  };

  const navGroups: AdminNavGroup[] = [
    {
      label: "Bàn làm việc & Dự báo",
      items: [
        {
          name: "Tổng quan",
          path: "/admin/dashboard",
          icon: LayoutDashboard,
          roles: ["SUPER_ADMIN", "ADMIN", "STAFF_MANAGER", "WAREHOUSE", "SALES", "SUPPORT", "MARKETING"],
          pagePermission: "PAGE_DASHBOARD",
        },
        {
          name: "Dự báo & Cảnh báo",
          path: "/admin/forecast",
          icon: TrendingUp,
          roles: ["SUPER_ADMIN", "ADMIN", "WAREHOUSE"],
          pagePermission: "PAGE_FORECAST",
        },
      ],
    },
    {
      label: "Đơn hàng & Vận hành",
      items: [
        {
          name: "Đơn hàng",
          path: "/admin/orders",
          icon: Package,
          roles: ["SUPER_ADMIN", "ADMIN", "SALES", "SUPPORT"],
          pagePermission: "PAGE_ORDERS",
        },
        {
          name: "Đổi trả hàng",
          path: "/admin/returns",
          icon: RotateCcw,
          roles: ["SUPER_ADMIN", "ADMIN", "SALES", "SUPPORT", "WAREHOUSE"],
          pagePermission: "PAGE_RETURNS",
        },
      ],
    },
    {
      label: "Sản phẩm & Kho vận",
      items: [
        {
          name: "Sản phẩm",
          path: "/admin/products",
          icon: ShoppingBag,
          roles: ["SUPER_ADMIN", "ADMIN", "MARKETING", "WAREHOUSE", "SALES", "SUPPORT"],
          pagePermission: "PAGE_PRODUCTS",
        },
        {
          name: "Tồn kho & Biến thể",
          path: "/admin/inventory",
          icon: Layers,
          roles: ["SUPER_ADMIN", "ADMIN", "WAREHOUSE"],
          pagePermission: "PAGE_INVENTORY",
        },
        {
          name: "Lô hàng & Truy xuất",
          path: "/admin/batches",
          icon: Boxes,
          roles: ["SUPER_ADMIN", "ADMIN", "WAREHOUSE"],
          pagePermission: "PAGE_BATCHES",
        },
        {
          name: "Danh mục",
          path: "/admin/categories",
          icon: FolderTree,
          roles: ["SUPER_ADMIN", "ADMIN", "MARKETING"],
          pagePermission: "PAGE_CATEGORIES",
        },
        {
          name: "Thương hiệu",
          path: "/admin/brands",
          icon: Tags,
          roles: ["SUPER_ADMIN", "ADMIN", "MARKETING"],
          pagePermission: "PAGE_BRANDS",
        },
      ],
    },
    {
      label: "Kinh doanh & Hệ thống",
      items: [
        {
          name: "Khách hàng",
          path: "/admin/customers",
          icon: Users,
          roles: ["SUPER_ADMIN", "ADMIN", "STAFF_MANAGER", "SALES", "SUPPORT"],
          pagePermission: "PAGE_CUSTOMERS",
        },
        {
          name: "Nhân sự & Phân quyền",
          path: "/admin/staff",
          icon: ShieldCheck,
          roles: ["SUPER_ADMIN", "ADMIN", "STAFF_MANAGER"],
          pagePermission: "PAGE_STAFF",
        },
        {
          name: "Khuyến mãi",
          path: "/admin/vouchers",
          icon: Ticket,
          roles: ["SUPER_ADMIN", "ADMIN", "MARKETING", "SALES"],
          pagePermission: "PAGE_VOUCHERS",
        },
        {
          name: "Nhật ký Hoạt động",
          path: "/admin/audit-logs",
          icon: History,
          roles: ["SUPER_ADMIN", "ADMIN", "STAFF_MANAGER"],
          pagePermission: "PAGE_AUDIT_LOGS",
        },
      ],
    },
  ];

  // Lọc động: Chỉ hiển thị các mục menu được phân quyền cho vai trò hiện tại
  const visibleNavGroups = navGroups
    .map((group) => ({
      ...group,
      items: group.items.filter(isRoleAllowedForItem),
    }))
    .filter((group) => group.items.length > 0);

  const allowedNavItems = visibleNavGroups.flatMap((group) => group.items);

  // Tìm nhanh chỉ gợi ý các phân hệ được phép truy cập
  const quickResults = quickQuery.trim()
    ? allowedNavItems
        .filter((item) =>
          item.name.toLocaleLowerCase("vi").includes(quickQuery.trim().toLocaleLowerCase("vi"))
        )
        .slice(0, 5)
    : [];

  // Route Guarding: Kiểm tra quyền truy cập đường dẫn hiện tại
  const currentPath = location.pathname;
  const isCurrentPathAllowed =
    userRole === "ROLE_SUPER_ADMIN" ||
    userRole === "SUPER_ADMIN" ||
    userRole === "ROLE_ADMIN" ||
    userRole === "ADMIN" ||
    allowedNavItems.some(
      (item) => item.path === currentPath || currentPath.startsWith(item.path + "/")
    );

  const fallbackPath = allowedNavItems[0]?.path || "/admin/dashboard";
  const allowedPermKey = allowedNavItems.map((i) => i.pagePermission).join(",");

  const loadOperationalNotifications = useCallback(async () => {
    if (!isAuthenticated || !isStaffOrAdmin) return;
    const permSet = new Set(allowedPermKey ? allowedPermKey.split(",") : []);
    setNotifLoading(true);
    const items: OperationalNotificationItem[] = [];
    try {
      const tasks: Promise<void>[] = [];
      if (permSet.has("PAGE_ORDERS")) {
        tasks.push(
          apiClient
            .get<{ data?: { totalElements?: number } }>("/admin/orders", { params: { status: "PENDING", page: 0, size: 1 } })
            .then((res) => {
              const count = Number(res?.data?.totalElements ?? 0);
              if (count > 0) {
                items.push({
                  id: "pending-orders",
                  title: `${count} đơn hàng chờ xác nhận`,
                  subtitle: "Cần kiểm duyệt và lên vận đơn GHN",
                  count,
                  path: "/admin/orders?status=PENDING",
                  tone: "amber",
                });
              }
            })
            .catch(() => {})
        );
      }
      if (permSet.has("PAGE_RETURNS")) {
        tasks.push(
          apiClient
            .get<{ data?: { totalElements?: number; content?: unknown[] } }>("/admin/returns", { params: { status: "REQUESTED", page: 0, size: 1 } })
            .then((res) => {
              const count = Number(res?.data?.totalElements ?? res?.data?.content?.length ?? 0);
              if (count > 0) {
                items.push({
                  id: "pending-returns",
                  title: `${count} yêu cầu đổi trả mới`,
                  subtitle: "Khách hàng đang chờ phản hồi xử lý",
                  count,
                  path: "/admin/returns?status=REQUESTED",
                  tone: "rose",
                });
              }
            })
            .catch(() => {})
        );
      }
      if (permSet.has("PAGE_FORECAST")) {
        tasks.push(
          apiClient
            .get<{ data?: { criticalCount?: number; warningCount?: number } }>("/admin/batches/forecast/summary", { params: { days: 30 } })
            .then((res) => {
              const critical = Number(res?.data?.criticalCount ?? 0);
              const warning = Number(res?.data?.warningCount ?? 0);
              const totalAlert = critical + warning;
              if (totalAlert > 0) {
                items.push({
                  id: "critical-stock",
                  title: `${totalAlert} SKU cần nhập bổ sung (${critical} cạn kho)`,
                  subtitle: "Cần lên kế hoạch nhập bổ sung sớm",
                  count: totalAlert,
                  path: "/admin/forecast?risk=CRITICAL",
                  tone: "rose",
                });
              }
            })
            .catch(() => {})
        );
      }
      if (permSet.has("PAGE_CUSTOMERS")) {
        tasks.push(
          apiClient
            .get<{ data?: { totalElements?: number } }>("/admin/contacts", { params: { status: "PENDING", page: 0, size: 1 } })
            .then((res) => {
              const count = Number(res?.data?.totalElements ?? 0);
              if (count > 0) {
                items.push({
                  id: "pending-contacts",
                  title: `${count} liên hệ khách hàng chờ phản hồi`,
                  subtitle: "Mở phân hệ Khách hàng > Liên hệ hỗ trợ",
                  count,
                  path: "/admin/customers?tab=contacts",
                  tone: "blue",
                });
              }
            })
            .catch(() => {})
        );
      }
      await Promise.all(tasks);
      setNotifItems(items);
    } finally {
      setNotifLoading(false);
    }
  }, [isAuthenticated, isStaffOrAdmin, allowedPermKey]);

  useEffect(() => {
    void loadOperationalNotifications();
  }, [loadOperationalNotifications]);

  if (isLoading) {
    if (!showAuthLoading) {
      return <div className="min-h-[100dvh] bg-zinc-50" />;
    }
    return <div className="flex min-h-[100dvh] items-center justify-center bg-zinc-50 text-sm text-zinc-500">Đang tải...</div>;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (!isStaffOrAdmin) {
    return <Navigate to="/" replace />;
  }

  if (currentPath === "/admin" || currentPath === "/admin/") {
    return <Navigate to={fallbackPath} replace />;
  }

  const totalNotifBadge = notifItems.length;

  return (
    <div className="flex h-[100dvh] overflow-hidden bg-zinc-50 font-sans">

      {/* Sidebar (Desktop & Mobile) */}
      <aside className={`
        fixed inset-y-0 left-0 z-50 flex w-[228px] flex-col bg-slate-950 text-white transform transition-transform duration-300 ease-in-out
        xl:relative xl:translate-x-0
        ${isSidebarOpen ? "translate-x-0" : "-translate-x-full"}
      `}>
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/10 px-4">
          <Link to={fallbackPath} className="flex items-center gap-3 text-white">
            <span className="grid h-9 w-9 place-items-center overflow-hidden rounded-lg bg-white p-1.5">
              <img src={logo} alt="" className="h-full w-full object-contain" />
            </span>
            <span>
              <strong className="block text-sm font-black tracking-tight">PeakSneaker</strong>
              <small className="block text-[9px] font-bold uppercase tracking-[0.18em] text-slate-400">Admin</small>
            </span>
          </Link>
          <button className="text-zinc-400 hover:text-white xl:hidden" onClick={() => setSidebarOpen(false)} aria-label="Đóng menu quản trị">
            &times;
          </button>
        </div>

        <nav className="flex-1 space-y-4 overflow-y-auto px-2.5 py-3">
          {visibleNavGroups.map((group) => (
            <div key={group.label}>
              <p className="mb-1 px-3 text-[9px] font-bold uppercase tracking-[0.16em] text-slate-600">{group.label}</p>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = location.pathname === item.path || (item.path !== '/admin/dashboard' && location.pathname.startsWith(item.path));
                  return (
                    <Link
                      key={item.path}
                      to={item.path}
                      onClick={() => setSidebarOpen(false)}
                      className={`flex h-10 items-center rounded-lg px-3 text-xs font-semibold transition-colors ${isActive ? "bg-blue-600 text-white shadow-sm shadow-blue-950/30" : "text-slate-400 hover:bg-white/5 hover:text-white"}`}
                    >
                      <Icon className="mr-3 h-4 w-4" />
                      {item.name}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="shrink-0 border-t border-zinc-800 p-3">
          <button onClick={logout} className="flex items-center w-full px-4 py-2.5 text-sm font-medium text-red-400 rounded-md hover:bg-red-500/10 hover:text-red-300 transition-colors">
            <LogOut className="w-5 h-5 mr-3" />
            Đăng xuất
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">

        {/* Topbar */}
        <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-3 sm:px-4 lg:px-5">
          <div className="flex min-w-0 items-center">
            <button className="mr-3 shrink-0 text-zinc-500 xl:hidden" onClick={() => setSidebarOpen(true)} aria-label="Mở menu quản trị">
              <Menu className="w-6 h-6" />
            </button>
            <div className="relative hidden w-[min(38vw,500px)] lg:block">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={quickQuery}
                onChange={(event) => setQuickQuery(event.target.value)}
                placeholder="Tìm nhanh chức năng quản trị..."
                aria-label="Tìm nhanh chức năng quản trị"
                className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-xs text-slate-700 outline-none transition focus:border-blue-300 focus:bg-white focus:ring-2 focus:ring-blue-100"
              />
              {quickResults.length > 0 && (
                <div className="absolute left-0 right-0 top-11 z-50 overflow-hidden rounded-xl border border-slate-200 bg-white p-1 shadow-xl">
                  {quickResults.map((item) => {
                    const Icon = item.icon;
                    return (
                      <Link key={item.path} to={item.path} onClick={() => setQuickQuery("")} className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 hover:text-slate-950">
                        <Icon className="h-4 w-4" /> {item.name}
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            <Link
              to="/"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 transition hover:bg-slate-50 shadow-sm"
            >
              <ExternalLink className="h-3.5 w-3.5 text-slate-500" />
              <span>Xem cửa hàng</span>
            </Link>

            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => {
                  const next = !isNotifOpen;
                  setIsNotifOpen(next);
                  if (next) void loadOperationalNotifications();
                }}
                className="relative p-2 text-zinc-500 hover:text-zinc-900 rounded-lg hover:bg-slate-100 transition-colors"
                title="Thông báo vận hành"
                aria-label="Thông báo vận hành"
              >
                <Bell className="w-5 h-5" />
                {totalNotifBadge > 0 && (
                  <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 bg-red-600 text-white text-[9px] font-black rounded-full flex items-center justify-center">
                    {totalNotifBadge > 99 ? "99+" : totalNotifBadge}
                  </span>
                )}
              </button>

              {isNotifOpen && (
                <div className="absolute right-0 top-11 z-50 w-80 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
                  <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                    <span className="text-xs font-black uppercase tracking-wider text-slate-900">
                      Thông báo vận hành
                    </span>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                      {notifItems.length} hạng mục
                    </span>
                  </div>
                  <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
                    {notifLoading && notifItems.length === 0 ? (
                      <div className="px-4 py-6 text-center text-xs text-slate-400">
                        Đang kiểm tra hàng đợi vận hành...
                      </div>
                    ) : notifItems.length === 0 ? (
                      <div className="px-4 py-6 text-center text-xs text-slate-500">
                        Không có cảnh báo tồn đọng nào cần xử lý ngay.
                      </div>
                    ) : (
                      notifItems.map((item) => (
                        <Link
                          key={item.id}
                          to={item.path}
                          onClick={() => setIsNotifOpen(false)}
                          className="flex items-start gap-3 px-4 py-3 transition hover:bg-slate-50"
                        >
                          <span
                            className={`mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg ${
                              item.tone === "rose"
                                ? "bg-rose-50 text-rose-600"
                                : item.tone === "amber"
                                  ? "bg-amber-50 text-amber-600"
                                  : "bg-blue-50 text-blue-600"
                            }`}
                          >
                            {item.id === "pending-contacts" ? (
                              <MessageSquare className="h-3.5 w-3.5" />
                            ) : (
                              <AlertTriangle className="h-3.5 w-3.5" />
                            )}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold text-slate-900">{item.title}</p>
                            <p className="mt-0.5 text-[11px] text-slate-500">{item.subtitle}</p>
                          </div>
                        </Link>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 pl-2 border-l border-zinc-200">
              <div className="w-8 h-8 rounded-full bg-zinc-900 text-white flex items-center justify-center font-bold text-xs uppercase shadow-sm">
                {user?.fullName ? user.fullName.charAt(0) : "AD"}
              </div>
              <div className="hidden text-left 2xl:block">
                <p className="text-xs font-bold text-zinc-900 leading-tight">{user?.fullName || "Quản trị viên"}</p>
                <p className="text-[10px] text-amber-600 font-semibold uppercase">{getRoleDisplayName(user?.role)}</p>
              </div>
            </div>
          </div>
        </header>

        {/* Dynamic Page Content */}
        <main className="flex-1 overflow-x-hidden overflow-y-auto bg-slate-50 p-3 sm:p-4 lg:p-5">
          <div className="mx-auto w-full max-w-[1800px]">
            {!isCurrentPathAllowed ? (
              <div className="flex flex-col items-center justify-center min-h-[60vh] text-center p-8 bg-white rounded-3xl border border-slate-200/80 shadow-sm max-w-lg mx-auto mt-12 space-y-4">
                <div className="w-16 h-16 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center border border-amber-200/80 shadow-sm">
                  <ShieldAlert className="w-8 h-8" />
                </div>
                <div className="space-y-1.5">
                  <h3 className="text-base font-black text-slate-900 tracking-tight">
                    Phân hệ không thuộc quyền truy cập
                  </h3>
                  <p className="text-xs text-slate-500 leading-relaxed max-w-sm">
                    Tài khoản của bạn (<span className="font-bold text-slate-700">{getRoleDisplayName(user?.role)}</span>) không được phân công phụ trách không gian làm việc này. Vui lòng liên hệ Quản lý Nhân sự nếu bạn cần được cấp quyền bổ sung.
                  </p>
                </div>
                <div className="pt-2 flex items-center gap-3">
                  <Link
                    to={fallbackPath}
                    className="inline-flex h-9 items-center gap-2 px-4 rounded-xl bg-slate-950 text-white font-bold text-xs hover:bg-slate-800 transition shadow-sm"
                  >
                    Về bàn làm việc của bạn
                  </Link>
                  <Link
                    to="/"
                    className="inline-flex h-9 items-center gap-2 px-4 rounded-xl border border-slate-200 text-slate-700 font-bold text-xs hover:bg-slate-50 transition"
                  >
                    Xem cửa hàng
                  </Link>
                </div>
              </div>
            ) : (
              <Outlet />
            )}
          </div>
        </main>
      </div>

      {/* Mobile Overlay */}
      {isSidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 xl:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

    </div>
  );
}
