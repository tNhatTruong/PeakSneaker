import { Package, Search, ChevronRight, Loader2 } from "lucide-react";
import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import PageBackButton from "../../components/common/PageBackButton";
import { useDelayedLoading } from "../../hooks/useDelayedLoading";
import { getOrders } from "../../services/orderService";
import type { OrderResponse } from "../../services/orderService";

const formatPrice = (price: number) =>
  new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(price);

const formatDateTime = (dateStr?: string | null) => {
  if (!dateStr) return "---";
  const d = new Date(dateStr);
  return isNaN(d.getTime())
    ? "---"
    : d.toLocaleString("vi-VN", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
};

const formatDateOnly = (dateStr?: string | null) => {
  if (!dateStr) return "---";
  const d = new Date(dateStr);
  return isNaN(d.getTime())
    ? "---"
    : d.toLocaleDateString("vi-VN", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      });
};

const getStatusInfo = (status: string) => {
  switch (status) {
    case "COMPLETED":
      return { color: "border-emerald-200 bg-emerald-50 text-emerald-800", text: "Hoàn thành" };
    case "DELIVERED":
      return { color: "border-zinc-950 bg-zinc-950 text-white", text: "Đã giao hàng" };
    case "SHIPPING":
      return { color: "border-zinc-300 bg-zinc-100 text-zinc-900", text: "Đang giao hàng" };
    case "PROCESSING":
      return { color: "border-zinc-300 bg-zinc-100 text-zinc-800", text: "Đang xử lý" };
    case "CONFIRMED":
      return { color: "border-zinc-300 bg-white text-zinc-900", text: "Đã xác nhận" };
    case "PENDING":
      return { color: "border-amber-200 bg-amber-50 text-amber-800", text: "Chờ xác nhận" };
    case "CANCELLED":
      return { color: "border-red-200 bg-red-50 text-red-700", text: "Đã hủy" };
    default:
      return { color: "border-zinc-200 bg-zinc-100 text-zinc-700", text: status };
  }
};

export default function OrderHistoryPage() {
  const [orders, setOrders] = useState<OrderResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const showLoading = useDelayedLoading(loading);

  useEffect(() => {
    const fetchOrders = async () => {
      try {
        setLoading(true);
        const data = await getOrders(0, 50);
        setOrders(data?.items || []);
      } catch (error) {
        console.error("Lỗi khi tải lịch sử đơn hàng:", error);
      } finally {
        setLoading(false);
      }
    };
    fetchOrders();
  }, []);

  const filteredOrders = (orders || []).filter(
    (order) =>
      order?.id?.toString().includes(searchQuery) ||
      order.orderCode?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <main className="min-h-[calc(100dvh-72px)] bg-zinc-50 px-4 py-8 text-zinc-950 sm:px-6 lg:px-8 lg:py-12">
      <div className="mx-auto max-w-6xl">
        <PageBackButton fallbackTo="/shop" label="Tiếp tục mua sắm" />

        <header className="mt-6 border-b border-zinc-200 pb-8">
          <h1 className="text-3xl font-black uppercase tracking-[-0.04em] text-zinc-950 sm:text-4xl">
            Lịch sử đơn hàng
          </h1>
          <p className="mt-2 text-sm text-zinc-500">
            Theo dõi trạng thái giao hàng và xem lại các sản phẩm bạn đã đặt mua.
          </p>
        </header>

        <section className="mt-8 border border-zinc-200 bg-white p-5 sm:p-8">
          <div className="mb-6 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
            <div className="relative w-full sm:w-80">
              <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm theo mã đơn hàng..."
                className="w-full border border-zinc-200 bg-zinc-50 py-2.5 pl-10 pr-4 text-sm outline-none transition-colors focus:border-zinc-950 focus:bg-white"
              />
            </div>
            {!loading && (
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-zinc-500">
                <strong className="text-zinc-950">{filteredOrders.length}</strong> đơn hàng
              </p>
            )}
          </div>

          {loading ? (
            showLoading ? (
              <div className="flex flex-col items-center justify-center py-20">
                <Loader2 className="mb-3 h-7 w-7 animate-spin text-zinc-950" />
                <p className="text-xs font-medium text-zinc-500">Đang tải lịch sử đơn hàng...</p>
              </div>
            ) : (
              <div className="min-h-[240px]" />
            )
          ) : orders.length === 0 ? (
            <div className="flex flex-col items-center py-20 text-center">
              <Package className="mb-4 h-12 w-12 text-zinc-300" strokeWidth={1.25} />
              <h2 className="text-lg font-black uppercase tracking-tight text-zinc-950">
                Chưa có đơn hàng nào
              </h2>
              <p className="mt-2 max-w-sm text-sm text-zinc-500">
                Bạn chưa thực hiện giao dịch nào tại PeakSneaker.
              </p>
              <Link
                to="/shop"
                className="mt-6 inline-flex h-12 items-center bg-zinc-950 px-7 text-xs font-black uppercase tracking-[0.14em] text-white transition-colors hover:bg-red-600"
              >
                Bắt đầu mua sắm
              </Link>
            </div>
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b-2 border-zinc-950 text-[11px] font-black uppercase tracking-[0.14em] text-zinc-950">
                      <th className="px-3 py-3.5">Mã đơn</th>
                      <th className="px-3 py-3.5">Ngày đặt</th>
                      <th className="px-3 py-3.5">Sản phẩm</th>
                      <th className="px-3 py-3.5">Tổng tiền</th>
                      <th className="px-3 py-3.5">Trạng thái</th>
                      <th className="px-3 py-3.5 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200">
                    {filteredOrders.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-sm text-zinc-500">
                          Không tìm thấy đơn hàng phù hợp với &ldquo;{searchQuery}&rdquo;
                        </td>
                      </tr>
                    )}
                    {filteredOrders.map((order) => {
                      const statusInfo = getStatusInfo(order.status);
                      const itemCount = order.items
                        ? order.items.reduce((sum, item) => sum + item.quantity, 0)
                        : 0;

                      return (
                        <tr
                          key={order.id}
                          className="group transition-colors hover:bg-zinc-50"
                        >
                          <td className="px-3 py-4 font-mono text-sm font-bold text-zinc-950">
                            {order.orderCode || `#${order.id}`}
                          </td>
                          <td className="px-3 py-4 text-zinc-600">
                            {formatDateTime(order.createdAt)}
                          </td>
                          <td className="px-3 py-4 text-zinc-600">{itemCount} sản phẩm</td>
                          <td className="px-3 py-4 font-black tabular-nums text-zinc-950">
                            {formatPrice(order.finalAmount)}
                          </td>
                          <td className="px-3 py-4">
                            <span
                              className={`inline-flex items-center border px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] ${statusInfo.color}`}
                            >
                              {statusInfo.text}
                            </span>
                          </td>
                          <td className="px-3 py-4 text-right">
                            <Link
                              to={`/orders/${order.id}`}
                              className="inline-flex items-center text-xs font-bold uppercase tracking-[0.12em] text-zinc-500 transition-colors hover:text-zinc-950"
                            >
                              Chi tiết
                              <ChevronRight className="ml-1 h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                            </Link>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Cards */}
              <div className="space-y-4 md:hidden">
                {filteredOrders.length === 0 && (
                  <div className="py-8 text-center text-sm text-zinc-500">
                    Không tìm thấy đơn hàng phù hợp với &ldquo;{searchQuery}&rdquo;
                  </div>
                )}
                {filteredOrders.map((order) => {
                  const statusInfo = getStatusInfo(order.status);
                  const itemCount = order.items
                    ? order.items.reduce((sum, item) => sum + item.quantity, 0)
                    : 0;

                  return (
                    <article
                      key={order.id}
                      className="flex flex-col gap-3 border border-zinc-200 bg-white p-4"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-sm font-bold text-zinc-950">
                          {order.orderCode || `#${order.id}`}
                        </span>
                        <span
                          className={`border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em] ${statusInfo.color}`}
                        >
                          {statusInfo.text}
                        </span>
                      </div>
                      <div className="flex justify-between border-y border-zinc-100 py-2.5 text-xs text-zinc-500">
                        <span>{formatDateOnly(order.createdAt)}</span>
                        <span className="font-semibold text-zinc-700">{itemCount} sản phẩm</span>
                      </div>
                      <div className="flex items-center justify-between pt-1">
                        <span className="text-lg font-black tabular-nums text-zinc-950">
                          {formatPrice(order.finalAmount)}
                        </span>
                        <Link
                          to={`/orders/${order.id}`}
                          className="inline-flex items-center border border-zinc-950 px-3 py-1.5 text-[11px] font-black uppercase tracking-[0.12em] text-zinc-950 transition-colors hover:bg-zinc-950 hover:text-white"
                        >
                          Chi tiết
                          <ChevronRight className="ml-1 h-3.5 w-3.5" />
                        </Link>
                      </div>
                    </article>
                  );
                })}
              </div>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
