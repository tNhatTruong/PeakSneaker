import { useEffect, useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import {
  CheckCircle2,
  Clock,
  CreditCard,
  Loader2,
  MapPin,
  MessageSquare,
  Package,
  RefreshCw,
  RotateCcw,
  Truck,
  X,
} from "lucide-react";
import toast from "react-hot-toast";
import PageBackButton from "../../components/common/PageBackButton";
import ReviewForm from "../../components/customer/ReviewForm";
import { useConfirm } from "../../hooks/useConfirm";
import { useDelayedLoading } from "../../hooks/useDelayedLoading";
import { API_BASE_URL } from "../../services/api";
import { cancelOrder, getOrderById, getOrderShipment, retryOrderPayment } from "../../services/orderService";
import type { OrderItemResponse, OrderResponse, ShipmentResponse } from "../../services/orderService";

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

const getOrderStatusMeta = (status: string) => {
  switch (status) {
    case "COMPLETED":
      return {
        label: "Hoàn thành",
        badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-800",
      };
    case "DELIVERED":
      return {
        label: "Đã giao hàng",
        badgeClass: "border-zinc-950 bg-zinc-950 text-white",
      };
    case "SHIPPING":
      return {
        label: "Đang giao hàng",
        badgeClass: "border-zinc-300 bg-zinc-100 text-zinc-900",
      };
    case "PROCESSING":
      return {
        label: "Đang xử lý",
        badgeClass: "border-zinc-300 bg-zinc-100 text-zinc-800",
      };
    case "CONFIRMED":
      return {
        label: "Đã xác nhận",
        badgeClass: "border-zinc-300 bg-white text-zinc-900",
      };
    case "PENDING":
      return {
        label: "Chờ xác nhận",
        badgeClass: "border-amber-200 bg-amber-50 text-amber-800",
      };
    case "CANCELLED":
      return {
        label: "Đã hủy",
        badgeClass: "border-red-200 bg-red-50 text-red-700",
      };
    default:
      return {
        label: status,
        badgeClass: "border-zinc-200 bg-zinc-100 text-zinc-700",
      };
  }
};

const getPaymentStatusMeta = (status: string) => {
  switch (status) {
    case "PAID":
      return {
        label: "Đã thanh toán",
        badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-800",
      };
    case "UNPAID":
      return {
        label: "Chưa thanh toán",
        badgeClass: "border-amber-200 bg-amber-50 text-amber-800",
      };
    case "PENDING":
      return {
        label: "Chờ thanh toán",
        badgeClass: "border-amber-200 bg-amber-50 text-amber-800",
      };
    case "FAILED":
      return {
        label: "Thanh toán thất bại",
        badgeClass: "border-red-200 bg-red-50 text-red-700",
      };
    case "REFUNDED":
      return {
        label: "Đã hoàn tiền",
        badgeClass: "border-zinc-300 bg-zinc-100 text-zinc-800",
      };
    default:
      return {
        label: status,
        badgeClass: "border-zinc-200 bg-zinc-100 text-zinc-700",
      };
  }
};

const getShipmentStatusText = (status: string) =>
  ({
    ready_to_pick: "Đã tạo vận đơn, chờ GHN lấy hàng",
    picking: "GHN đang lấy hàng",
    money_collect_picking: "GHN đang lấy hàng và thu tiền",
    picked: "GHN đã lấy hàng",
    storing: "Đang lưu kho trung chuyển",
    transporting: "Đang vận chuyển",
    sorting: "Đang phân loại",
    delivering: "Đang giao đến người nhận",
    money_collect_delivering: "Đang giao và thu tiền hộ",
    delivered: "Giao hàng thành công",
    delivery_fail: "Giao hàng chưa thành công",
    waiting_to_return: "Đang chờ hoàn hàng",
    return: "Bắt đầu hoàn hàng",
    return_transporting: "Đang vận chuyển hàng hoàn",
    return_sorting: "Đang phân loại hàng hoàn",
    returning: "Đang hoàn về cửa hàng",
    return_fail: "Hoàn hàng chưa thành công",
    returned: "Cửa hàng đã nhận lại hàng",
    cancel: "Vận đơn đã hủy",
    exception: "Vận đơn cần được kiểm tra",
    damage: "Hàng hóa được ghi nhận hư hỏng",
    lost: "Hàng hóa được ghi nhận thất lạc",
  })[status.toLowerCase()] ?? status;

export default function OrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { confirm } = useConfirm();
  const [order, setOrder] = useState<OrderResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isCancelling, setIsCancelling] = useState(false);
  const [isRetryingPayment, setIsRetryingPayment] = useState(false);
  const [shipment, setShipment] = useState<ShipmentResponse | null>(null);
  const [reviewProductId, setReviewProductId] = useState<number | null>(null);

  const showLoading = useDelayedLoading(loading);

  useEffect(() => {
    const fetchOrder = async () => {
      try {
        setLoading(true);
        if (!id) return;
        const data = await getOrderById(Number(id));
        setOrder(data);
        try {
          setShipment(await getOrderShipment(Number(id)));
        } catch {
          setShipment(null);
        }
      } catch (err) {
        console.error("Lỗi khi tải chi tiết đơn hàng:", err);
        setError("Không thể tải thông tin chi tiết đơn hàng hoặc bạn không có quyền xem.");
      } finally {
        setLoading(false);
      }
    };
    fetchOrder();
  }, [id]);

  if (loading) {
    if (!showLoading) {
      return <main className="min-h-[calc(100dvh-72px)] bg-zinc-50" />;
    }
    return (
      <main className="grid min-h-[calc(100dvh-72px)] place-items-center bg-zinc-50 px-4">
        <div className="text-center">
          <Loader2 className="mx-auto h-7 w-7 animate-spin text-zinc-950" />
          <p className="mt-3 text-xs font-medium text-zinc-500">Đang tải chi tiết đơn hàng...</p>
        </div>
      </main>
    );
  }

  if (error || !order) {
    return (
      <main className="grid min-h-[calc(100dvh-72px)] place-items-center bg-zinc-50 px-4">
        <div className="w-full max-w-md border border-zinc-200 bg-white p-10 text-center">
          <Package className="mx-auto h-10 w-10 text-zinc-300" strokeWidth={1.5} />
          <p className="mt-4 text-sm font-bold text-zinc-900">
            {error || "Không tìm thấy đơn hàng"}
          </p>
          <Link
            to="/orders"
            className="mt-6 inline-flex h-11 items-center justify-center bg-zinc-950 px-6 text-xs font-black uppercase tracking-[0.14em] text-white transition-colors hover:bg-red-600"
          >
            Quay lại lịch sử đơn hàng
          </Link>
        </div>
      </main>
    );
  }

  const orderStatus = getOrderStatusMeta(order.status);
  const paymentStatus = getPaymentStatusMeta(order.paymentStatus);
  const paymentMethodLabel =
    order.paymentMethod === "VNPAY"
      ? "Thanh toán trực tuyến VNPay"
      : "Thanh toán khi nhận hàng";
  const canRetryVnpay =
    order.paymentMethod === "VNPAY" &&
    order.status !== "CANCELLED" &&
    order.paymentStatus !== "PAID" &&
    order.paymentStatus !== "REFUNDED";
  const totalQuantity = order.items
    ? order.items.reduce((sum, item) => sum + item.quantity, 0)
    : 0;

  const handleBuyNow = (item: OrderItemResponse) => {
    const rawVariant = (item.variantName ?? "").trim();
    const dashParts = rawVariant.includes("-") ? rawVariant.split("-") : null;
    const spaceTokens = rawVariant.split(/\s+/).filter(Boolean);
    const fallbackSize = dashParts
      ? dashParts[1]?.trim()
      : spaceTokens.length > 1
        ? spaceTokens[spaceTokens.length - 1]
        : undefined;
    const fallbackColor = dashParts
      ? dashParts[0]?.trim()
      : spaceTokens.length > 1
        ? spaceTokens.slice(0, -1).join(" ")
        : rawVariant || undefined;

    const buyNowItem = {
      id: item.productVariantId,
      productName: item.productName,
      productThumbnail: item.imageUrl,
      size: item.size || fallbackSize || "N/A",
      color: item.color || fallbackColor || "N/A",
      price: item.unitPrice,
      quantity: 1,
    };
    navigate("/checkout", {
      state: {
        buyNowVariantId: item.productVariantId,
        buyNowQuantity: 1,
        buyNowItem,
      },
    });
  };

  const handleCancelOrder = async () => {
    const accepted = await confirm({
      title: "Hủy đơn hàng",
      message: "Bạn có chắc muốn hủy đơn hàng này? Tồn kho sản phẩm sẽ được hoàn lại.",
      confirmLabel: "Hủy đơn hàng",
      tone: "danger",
    });
    if (!accepted) return;
    setIsCancelling(true);
    try {
      const updatedOrder = await cancelOrder(order.id);
      setOrder(updatedOrder);
      toast.success("Đã hủy đơn hàng và hoàn lại tồn kho.");
    } catch (cancelError: unknown) {
      const message =
        typeof cancelError === "object" && cancelError !== null && "response" in cancelError
          ? (cancelError as { response?: { data?: { message?: string } } }).response?.data?.message
          : null;
      toast.error(message || "Không thể hủy đơn hàng.");
    } finally {
      setIsCancelling(false);
    }
  };

  const handleRetryPayment = async () => {
    setIsRetryingPayment(true);
    try {
      const res = await retryOrderPayment(order.id);
      if (res.paymentUrl) {
        toast.success("Đang chuyển hướng đến cổng thanh toán VNPay...");
        window.location.href = res.paymentUrl;
      } else {
        toast.error("Không thể khởi tạo liên kết thanh toán VNPay.");
      }
    } catch (retryError: unknown) {
      const message =
        typeof retryError === "object" && retryError !== null && "response" in retryError
          ? (retryError as { response?: { data?: { message?: string } } }).response?.data?.message
          : null;
      toast.error(message || "Không thể khởi tạo lại thanh toán VNPay.");
    } finally {
      setIsRetryingPayment(false);
    }
  };

  return (
    <main className="min-h-[calc(100dvh-72px)] bg-zinc-50 px-4 py-8 text-zinc-950 sm:px-6 lg:px-8 lg:py-12">
      <div className="mx-auto max-w-6xl">
        <PageBackButton fallbackTo="/orders" label="Quay lại lịch sử đơn hàng" alwaysUseFallback />

        {/* Editorial Page Header */}
        <header className="mt-6 flex flex-col gap-6 border-b border-zinc-200 pb-8 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-zinc-400">
              Đơn hàng · {formatDateTime(order.createdAt)}
            </p>
            <h1 className="mt-2 text-3xl font-black uppercase tracking-[-0.04em] text-zinc-950 sm:text-4xl">
              Chi tiết đơn hàng
            </h1>
            <div className="mt-3 flex flex-wrap items-center gap-2.5">
              <span className="border border-zinc-200 bg-white px-3 py-1 font-mono text-sm font-bold text-zinc-900">
                {order.orderCode || `#${order.id}`}
              </span>
              <span
                className={`inline-flex items-center gap-1.5 border px-3 py-1 text-[11px] font-bold uppercase tracking-[0.12em] ${orderStatus.badgeClass}`}
              >
                {order.status === "COMPLETED" ? (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                ) : order.status === "SHIPPING" || order.status === "DELIVERED" ? (
                  <Truck className="h-3.5 w-3.5" />
                ) : (
                  <Clock className="h-3.5 w-3.5" />
                )}
                {orderStatus.label}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {canRetryVnpay && (
              <button
                type="button"
                onClick={() => void handleRetryPayment()}
                disabled={isRetryingPayment}
                className="inline-flex h-11 items-center gap-2 bg-zinc-950 px-5 text-xs font-black uppercase tracking-[0.12em] text-white transition-colors hover:bg-red-600 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isRetryingPayment ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <CreditCard className="h-3.5 w-3.5" />
                )}
                {isRetryingPayment ? "Đang chuyển hướng..." : "Thanh toán lại VNPay"}
              </button>
            )}
            {(order.status === "COMPLETED" || order.status === "DELIVERED") && (
              <Link
                to={`/orders/${order.id}/return`}
                className="inline-flex h-11 items-center gap-2 bg-zinc-950 px-5 text-xs font-black uppercase tracking-[0.12em] text-white transition-colors hover:bg-red-600"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Yêu cầu đổi trả
              </Link>
            )}
            {(order.status === "PENDING" || order.status === "CONFIRMED") && (
              <button
                type="button"
                onClick={() => void handleCancelOrder()}
                disabled={isCancelling}
                className="inline-flex h-11 items-center gap-2 border border-red-200 bg-white px-5 text-xs font-black uppercase tracking-[0.12em] text-red-600 transition-colors hover:border-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <X className="h-3.5 w-3.5" />
                {isCancelling ? "Đang hủy..." : "Hủy đơn hàng"}
              </button>
            )}
          </div>
        </header>

        {/* Main 2-column Grid */}
        <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
          {/* Left column: Items + Shipment + Note */}
          <div className="space-y-6">
            {/* Items Section */}
            <section className="border border-zinc-200 bg-white">
              <div className="flex items-center justify-between border-b border-zinc-200 px-6 py-4">
                <h2 className="text-sm font-black uppercase tracking-[0.12em] text-zinc-950">
                  Sản phẩm đã đặt
                </h2>
                <span className="text-xs font-semibold text-zinc-500">
                  {totalQuantity} sản phẩm
                </span>
              </div>

              <div className="divide-y divide-zinc-200">
                {order.items?.map((item) => (
                  <article
                    key={item.id}
                    className="flex flex-col gap-5 p-5 sm:flex-row sm:p-6"
                  >
                    <Link
                      to={`/products/${item.productId}`}
                      className="h-28 w-full shrink-0 overflow-hidden border border-zinc-200 bg-zinc-50 sm:w-28"
                    >
                      <img
                        src={
                          item.imageUrl
                            ? item.imageUrl.startsWith("http")
                              ? item.imageUrl
                              : `${API_BASE_URL}/images/${item.imageUrl}`
                            : "https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=500&q=80"
                        }
                        alt={item.productName}
                        className="h-full w-full object-contain p-1.5 transition-transform duration-300 hover:scale-105"
                        onError={(e) => {
                          (e.target as HTMLImageElement).src =
                            "https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=500&q=80";
                        }}
                      />
                    </Link>

                    <div className="flex min-w-0 flex-1 flex-col justify-between gap-4">
                      <div>
                        <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                          {item.sku}
                        </p>
                        <Link
                          to={`/products/${item.productId}`}
                          className="mt-1 block text-base font-black leading-snug text-zinc-950 hover:underline sm:text-lg"
                        >
                          {item.productName}
                        </Link>
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <span className="border border-zinc-200 bg-zinc-50 px-2.5 py-0.5 text-xs font-semibold text-zinc-700">
                            {item.variantName}
                          </span>
                          <span className="text-xs font-medium text-zinc-500">
                            Số lượng: <strong className="text-zinc-950">{item.quantity}</strong>
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-end justify-between gap-3 border-t border-zinc-100 pt-3">
                        <div className="text-xs text-zinc-500">
                          {formatPrice(item.unitPrice)} × {item.quantity}
                        </div>
                        <div className="text-lg font-black tabular-nums text-zinc-950">
                          {formatPrice(item.subtotal)}
                        </div>
                      </div>

                      {(order.status === "COMPLETED" || order.status === "DELIVERED") && (
                        <div className="flex flex-wrap gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => setReviewProductId(item.productId)}
                            className="inline-flex h-9 items-center justify-center gap-1.5 border border-zinc-950 bg-white px-4 text-[11px] font-black uppercase tracking-[0.12em] text-zinc-950 transition-colors hover:bg-zinc-100"
                          >
                            <MessageSquare className="h-3.5 w-3.5" />
                            Đánh giá
                          </button>
                          <button
                            type="button"
                            onClick={() => handleBuyNow(item)}
                            className="inline-flex h-9 items-center justify-center gap-1.5 bg-zinc-950 px-4 text-[11px] font-black uppercase tracking-[0.12em] text-white transition-colors hover:bg-red-600"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                            Mua lại
                          </button>
                        </div>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            </section>

            {/* Shipment Timeline */}
            {shipment && (
              <section className="border border-zinc-200 bg-white p-6">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-zinc-200 pb-4">
                  <div>
                    <h2 className="text-sm font-black uppercase tracking-[0.12em] text-zinc-950">
                      Hành trình giao hàng
                    </h2>
                    <p className="mt-1 font-mono text-xs text-zinc-500">
                      GHN · {shipment.providerOrderCode}
                    </p>
                  </div>
                  <span className="border border-zinc-950 bg-zinc-950 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.1em] text-white">
                    {getShipmentStatusText(shipment.providerStatus)}
                  </span>
                </div>

                <ol className="mt-5 space-y-5 border-l border-zinc-200 pl-5">
                  {shipment.events.length === 0 ? (
                    <li className="text-sm text-zinc-500">
                      Vận đơn đã được khởi tạo, đang chờ đơn vị vận chuyển cập nhật.
                    </li>
                  ) : (
                    shipment.events
                      .filter((event) => event.applied)
                      .map((event, idx) => (
                        <li key={event.id} className="relative">
                          <span
                            className={`absolute -left-[25px] top-1.5 h-2.5 w-2.5 ring-4 ring-white ${
                              idx === 0 ? "bg-zinc-950" : "bg-zinc-400"
                            }`}
                          />
                          <p className="text-sm font-bold text-zinc-900">
                            {getShipmentStatusText(event.providerStatus)}
                          </p>
                          <p className="mt-0.5 text-xs text-zinc-400">
                            {formatDateTime(event.occurredAt)}
                          </p>
                        </li>
                      ))
                  )}
                </ol>
              </section>
            )}

            {/* Order Note */}
            {order.note && (
              <section className="border border-zinc-200 border-l-2 border-l-zinc-950 bg-white p-5">
                <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-zinc-400">
                  Ghi chú đơn hàng
                </p>
                <p className="mt-1.5 text-sm leading-6 text-zinc-700">{order.note}</p>
              </section>
            )}
          </div>

          {/* Right Sidebar: Payment Summary + Shipping Address */}
          <aside className="space-y-6 lg:sticky lg:top-24 lg:self-start">
            {/* Payment Summary Card */}
            <section className="border border-zinc-200 border-t-2 border-t-zinc-950 bg-white p-6">
              <h2 className="flex items-center gap-2 text-sm font-black uppercase tracking-[0.12em] text-zinc-950">
                <CreditCard className="h-4 w-4 text-zinc-500" />
                Tóm tắt thanh toán
              </h2>

              <div className="mt-5 space-y-3.5 border-y border-zinc-200 py-5 text-sm">
                <div className="flex justify-between text-zinc-600">
                  <span>Tạm tính</span>
                  <span className="font-semibold tabular-nums text-zinc-950">
                    {formatPrice(order.subtotalAmount)}
                  </span>
                </div>
                <div className="flex justify-between text-zinc-600">
                  <span>Phí giao hàng</span>
                  <span className="font-semibold tabular-nums text-zinc-950">
                    {formatPrice(order.shippingFee)}
                  </span>
                </div>
                {order.discountAmount > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>
                      Giảm giá{order.voucherCode ? ` · ${order.voucherCode}` : ""}
                    </span>
                    <span className="font-semibold tabular-nums">
                      -{formatPrice(order.discountAmount)}
                    </span>
                  </div>
                )}
              </div>

              <div className="flex items-end justify-between py-5">
                <span className="text-xs font-black uppercase tracking-[0.14em] text-zinc-950">
                  Tổng cộng
                </span>
                <span className="text-2xl font-black tabular-nums tracking-tight text-zinc-950">
                  {formatPrice(order.finalAmount)}
                </span>
              </div>

              <div className="space-y-3 border-t border-zinc-200 pt-4 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold uppercase tracking-[0.12em] text-zinc-400">
                    Phương thức
                  </span>
                  <span className="font-bold text-zinc-900">{paymentMethodLabel}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold uppercase tracking-[0.12em] text-zinc-400">
                    Trạng thái thanh toán
                  </span>
                  <span
                    className={`shrink-0 whitespace-nowrap border px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] ${paymentStatus.badgeClass}`}
                  >
                    {paymentStatus.label}
                  </span>
                </div>
                {canRetryVnpay && (
                  <button
                    type="button"
                    onClick={() => void handleRetryPayment()}
                    disabled={isRetryingPayment}
                    className="mt-2 flex h-11 w-full items-center justify-center gap-2 bg-zinc-950 px-4 text-xs font-black uppercase tracking-[0.12em] text-white transition-colors hover:bg-red-600 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {isRetryingPayment ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <CreditCard className="h-4 w-4" />
                    )}
                    {isRetryingPayment ? "Đang chuyển hướng..." : "Thanh toán ngay qua VNPay"}
                  </button>
                )}
              </div>
            </section>

            {/* Shipping Info Card */}
            <section className="border border-zinc-200 bg-white p-6">
              <h2 className="flex items-center gap-2 border-b border-zinc-200 pb-4 text-sm font-black uppercase tracking-[0.12em] text-zinc-950">
                <MapPin className="h-4 w-4 text-zinc-500" />
                Thông tin nhận hàng
              </h2>
              <div className="mt-4 space-y-1.5 text-sm text-zinc-600">
                <p className="font-bold text-zinc-950">{order.shippingName}</p>
                <p className="font-mono text-xs text-zinc-500">{order.shippingPhone}</p>
                <p className="mt-3 border-t border-zinc-100 pt-3 leading-6">
                  <span className="block font-medium text-zinc-900">{order.shippingStreet}</span>
                  <span>
                    {order.shippingWard}, {order.shippingDistrict}, {order.shippingProvince}
                  </span>
                </p>
              </div>
            </section>
          </aside>
        </div>
      </div>

      {/* Review Modal */}
      {reviewProductId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
          <div className="relative w-full max-w-md border border-zinc-200 bg-white shadow-xl">
            <button
              type="button"
              onClick={() => setReviewProductId(null)}
              className="absolute right-4 top-4 text-zinc-400 transition-colors hover:text-zinc-950"
              aria-label="Đóng hộp thoại đánh giá"
            >
              <X className="h-5 w-5" />
            </button>
            <div className="p-6 md:p-8">
              <ReviewForm
                productId={reviewProductId}
                onReviewSubmitted={() => setReviewProductId(null)}
              />
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
