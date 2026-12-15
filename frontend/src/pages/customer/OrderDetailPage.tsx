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
import {
  cancelOrder,
  confirmOrderReceived,
  getOrderById,
  getOrderShipment,
  retryOrderPayment,
} from "../../services/orderService";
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
  const [isConfirmingReceived, setIsConfirmingReceived] = useState(false);
  const [isRetryingPayment, setIsRetryingPayment] = useState(false);
  const [shipment, setShipment] = useState<ShipmentResponse | null>(null);
  const [reviewProductId, setReviewProductId] = useState<number | null>(null);

  const showLoading = useDelayedLoading(loading);

  // SD-08.1. Mở trang chi tiết đơn hàng
  useEffect(() => {
    const fetchOrder = async () => {
      try {
        setLoading(true);
        if (!id) return;
        // SD-08.2. GET /api/v1/orders/{id}
        const data = await getOrderById(Number(id));
        // SD-08.8. Hiển thị chi tiết & hành trình GHN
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
  const hasOpenReturn =
    order.latestReturnStatus === "REQUESTED" ||
    order.latestReturnStatus === "APPROVED" ||
    order.latestReturnStatus === "GOODS_RECEIVED";
  const totalQuantity = order.items
    ? order.items.reduce((sum, item) => sum + item.quantity, 0)
    : 0;

  // SD-08.39. Nhấn Mua lại sản phẩm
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
    // SD-08.40. Nạp biến thể sang trang Thanh toán
    navigate("/checkout", {
      state: {
        buyNowVariantId: item.productVariantId,
        buyNowQuantity: 1,
        buyNowItem,
      },
    });
  };

  // SD-08.9. Nhập lý do & xác nhận Hủy đơn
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
      // SD-08.10. POST /api/v1/orders/{id}/cancel
      const updatedOrder = await cancelOrder(order.id);
      // SD-08.18. Hiển thị trạng thái Đã hủy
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

  // SD-08.19. Nhấn Đã nhận được hàng
  const handleConfirmReceived = async () => {
    const accepted = await confirm({
      title: "Xác nhận đã nhận được hàng",
      message:
        "Bạn xác nhận đã nhận đủ sản phẩm và hài lòng với đơn hàng này? Sau khi xác nhận, đơn hàng sẽ chuyển sang trạng thái Hoàn thành và không thể tạo yêu cầu đổi trả.",
      confirmLabel: "Đã nhận được hàng",
    });
    if (!accepted) return;
    setIsConfirmingReceived(true);
    try {
      // SD-08.20. POST /api/v1/orders/{id}/confirm-received
      const updatedOrder = await confirmOrderReceived(order.id);
      // SD-08.28. Mở nút Đánh giá & Mua lại
      setOrder(updatedOrder);
      toast.success("Cảm ơn bạn đã xác nhận! Đơn hàng đã hoàn thành.");
    } catch (confirmError: unknown) {
      const message =
        typeof confirmError === "object" && confirmError !== null && "response" in confirmError
          ? (confirmError as { response?: { data?: { message?: string } } }).response?.data?.message
          : null;
      toast.error(message || "Không thể xác nhận đã nhận hàng.");
    } finally {
      setIsConfirmingReceived(false);
    }
  };

  // SD-08.35. Nhấn Thanh toán lại VNPay
  const handleRetryPayment = async () => {
    setIsRetryingPayment(true);
    try {
      // SD-08.36. retryPayment(orderId)
      const res = await retryOrderPayment(order.id);
      if (res.paymentUrl) {
        toast.success("Đang chuyển hướng đến cổng thanh toán VNPay...");
        // SD-08.37. paymentResult / SD-08.38. Cập nhật trạng thái thanh toán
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
    <main className="min-h-[calc(100dvh-72px)] bg-zinc-50 px-4 py-8 text-zinc-950 sm:px-6 lg:px-8 lg:py-10">
      <div className="mx-auto max-w-4xl">
        <PageBackButton fallbackTo="/orders" label="Quay lại lịch sử đơn hàng" alwaysUseFallback />

        {/* Single Unified Order Sheet */}
        <div className="mt-6 border border-zinc-200 border-t-2 border-t-zinc-950 bg-white">
          {/* 1. Order Header & Primary Actions */}
          <header className="flex flex-col gap-4 border-b border-zinc-200 p-6 sm:p-8 md:flex-row md:items-center md:justify-between">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-zinc-400">
                Chi tiết đơn hàng · {formatDateTime(order.createdAt)}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-3">
                <h1 className="font-mono text-2xl font-black tracking-tight text-zinc-950 sm:text-3xl">
                  {order.orderCode || `#${order.id}`}
                </h1>
                <span
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap border px-3 py-1 text-[11px] font-bold uppercase tracking-[0.12em] ${orderStatus.badgeClass}`}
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

            {(canRetryVnpay || order.status === "PENDING" || order.status === "CONFIRMED") && (
              <div className="flex shrink-0 flex-wrap items-center gap-2.5">
                {canRetryVnpay && (
                  <button
                    type="button"
                    onClick={() => void handleRetryPayment()}
                    disabled={isRetryingPayment}
                    className="inline-flex h-10 items-center gap-2 whitespace-nowrap bg-zinc-950 px-4 text-xs font-black uppercase tracking-[0.12em] text-white transition-colors hover:bg-red-600 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {isRetryingPayment ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <CreditCard className="h-3.5 w-3.5" />
                    )}
                    {isRetryingPayment ? "Đang chuyển hướng..." : "Thanh toán lại VNPay"}
                  </button>
                )}
                {(order.status === "PENDING" || order.status === "CONFIRMED") && (
                  <button
                    type="button"
                    onClick={() => void handleCancelOrder()}
                    disabled={isCancelling}
                    className="inline-flex h-10 items-center gap-2 whitespace-nowrap border border-red-200 bg-white px-4 text-xs font-black uppercase tracking-[0.12em] text-red-600 transition-colors hover:border-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <X className="h-3.5 w-3.5" />
                    {isCancelling ? "Đang hủy..." : "Hủy đơn hàng"}
                  </button>
                )}
              </div>
            )}
          </header>

          {order.status === "DELIVERED" && (
            <div className="flex flex-col gap-4 border-b border-zinc-200 bg-emerald-50/60 px-6 py-4 sm:px-8 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-start gap-2.5 text-xs text-emerald-950">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <p className="leading-5">
                  {hasOpenReturn
                    ? "Đơn hàng đang có yêu cầu đổi trả chưa xử lý xong. Hệ thống tạm giữ trạng thái Đã giao hàng cho đến khi phiếu đổi trả được giải quyết."
                    : "Đơn hàng đã được giao. Vui lòng kiểm tra sản phẩm trong vòng 7 ngày; sau thời hạn này đơn sẽ tự động chuyển sang Hoàn thành."}
                </p>
              </div>
              <div className="grid shrink-0 grid-cols-1 gap-2.5 sm:grid-cols-2 lg:flex lg:items-center">
                <Link
                  to={`/orders/${order.id}/return`}
                  className="inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap border border-zinc-300 bg-white px-4 text-xs font-bold uppercase tracking-[0.1em] text-zinc-800 transition-colors hover:border-zinc-950 hover:text-zinc-950"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Yêu cầu đổi trả
                </Link>
                <button
                  type="button"
                  onClick={() => void handleConfirmReceived()}
                  disabled={isConfirmingReceived || hasOpenReturn}
                  title={
                    hasOpenReturn
                      ? "Không thể xác nhận hoàn thành khi đang có yêu cầu đổi trả chưa xử lý xong"
                      : "Xác nhận bạn đã nhận được hàng và hoàn tất đơn"
                  }
                  className="inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap bg-emerald-600 px-5 text-xs font-black uppercase tracking-[0.1em] text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isConfirmingReceived ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  )}
                  {isConfirmingReceived ? "Đang xác nhận..." : "Đã nhận được hàng"}
                </button>
              </div>
            </div>
          )}

          {/* 2. Balanced 2-column Shipping & Payment Metadata */}
          <section className="grid grid-cols-1 divide-y divide-zinc-200 border-b border-zinc-200 md:grid-cols-2 md:divide-x md:divide-y-0">
            <div className="p-6 sm:px-8">
              <h2 className="flex items-center gap-2 text-xs font-black uppercase tracking-[0.14em] text-zinc-950">
                <MapPin className="h-4 w-4 text-zinc-400" />
                Thông tin nhận hàng
              </h2>
              <div className="mt-4 space-y-1.5 text-sm text-zinc-600">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                  <span className="font-bold text-zinc-950">{order.shippingName}</span>
                  <span className="font-mono text-xs text-zinc-500">{order.shippingPhone}</span>
                </div>
                <p className="leading-6 text-zinc-700">
                  {order.shippingStreet}, {order.shippingWard}, {order.shippingDistrict},{" "}
                  {order.shippingProvince}
                </p>
                {order.note && (
                  <p className="pt-2 text-xs text-zinc-500">
                    <span className="font-bold uppercase tracking-wider text-zinc-400">Ghi chú: </span>
                    <span className="text-zinc-700">{order.note}</span>
                  </p>
                )}
              </div>
            </div>

            <div className="p-6 sm:px-8">
              <h2 className="flex items-center gap-2 text-xs font-black uppercase tracking-[0.14em] text-zinc-950">
                <CreditCard className="h-4 w-4 text-zinc-400" />
                Thanh toán & giao vận
              </h2>
              <dl className="mt-4 space-y-3 text-sm">
                <div className="flex items-center justify-between gap-4">
                  <dt className="shrink-0 whitespace-nowrap text-xs font-semibold uppercase tracking-[0.1em] text-zinc-400">
                    Phương thức
                  </dt>
                  <dd className="text-right font-bold text-zinc-900">{paymentMethodLabel}</dd>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <dt className="shrink-0 whitespace-nowrap text-xs font-semibold uppercase tracking-[0.1em] text-zinc-400">
                    Thanh toán
                  </dt>
                  <dd>
                    <span
                      className={`inline-block whitespace-nowrap border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em] ${paymentStatus.badgeClass}`}
                    >
                      {paymentStatus.label}
                    </span>
                  </dd>
                </div>
                {shipment && (
                  <div className="flex items-center justify-between gap-4">
                    <dt className="shrink-0 whitespace-nowrap text-xs font-semibold uppercase tracking-[0.1em] text-zinc-400">
                      Mã vận đơn GHN
                    </dt>
                    <dd className="font-mono text-xs font-bold text-zinc-900">
                      {shipment.providerOrderCode}
                    </dd>
                  </div>
                )}
              </dl>
            </div>
          </section>

          {/* 3. Ordered Products */}
          <section className="border-b border-zinc-200">
            <div className="flex items-center justify-between border-b border-zinc-100 bg-zinc-50/60 px-6 py-3.5 sm:px-8">
              <h2 className="text-xs font-black uppercase tracking-[0.14em] text-zinc-950">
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
                  className="flex flex-col gap-5 p-6 sm:flex-row sm:items-center sm:px-8"
                >
                  <Link
                    to={`/products/${item.productId}`}
                    className="h-24 w-24 shrink-0 overflow-hidden border border-zinc-200 bg-zinc-50"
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

                  <div className="flex min-w-0 flex-1 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                        {item.sku}
                      </p>
                      <Link
                        to={`/products/${item.productId}`}
                        className="mt-0.5 block text-base font-black leading-snug text-zinc-950 hover:underline"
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
                      {order.status === "COMPLETED" && (
                        <div className="mt-3 flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => setReviewProductId(item.productId)}
                            className="inline-flex h-8 items-center justify-center gap-1.5 border border-zinc-950 bg-white px-3.5 text-[11px] font-black uppercase tracking-[0.12em] text-zinc-950 transition-colors hover:bg-zinc-100"
                          >
                            <MessageSquare className="h-3.5 w-3.5" />
                            Đánh giá
                          </button>
                          <button
                            type="button"
                            onClick={() => handleBuyNow(item)}
                            className="inline-flex h-8 items-center justify-center gap-1.5 bg-zinc-950 px-3.5 text-[11px] font-black uppercase tracking-[0.12em] text-white transition-colors hover:bg-red-600"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                            Mua lại
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="flex items-baseline justify-between gap-4 border-t border-zinc-100 pt-3 sm:flex-col sm:items-end sm:border-t-0 sm:pt-0">
                      <span className="text-xs tabular-nums text-zinc-500">
                        {formatPrice(item.unitPrice)} × {item.quantity}
                      </span>
                      <span className="text-lg font-black tabular-nums text-zinc-950">
                        {formatPrice(item.subtotal)}
                      </span>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </section>

          {/* 4. Shipment Timeline (embedded seamlessly when available) */}
          {shipment && (
            <section className="border-b border-zinc-200 p-6 sm:px-8">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-xs font-black uppercase tracking-[0.14em] text-zinc-950">
                    Hành trình giao hàng
                  </h2>
                  <p className="mt-0.5 font-mono text-xs text-zinc-500">
                    GHN · {shipment.providerOrderCode}
                  </p>
                </div>
                <span className="border border-zinc-950 bg-zinc-950 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.1em] text-white">
                  {getShipmentStatusText(shipment.providerStatus)}
                </span>
              </div>

              <ol className="mt-5 space-y-4 border-l border-zinc-200 pl-5">
                {shipment.events.length === 0 ? (
                  <li className="text-sm text-zinc-500">
                    Vận đơn đã được khởi tạo, đang chờ đơn vị vận chuyển cập nhật.
                  </li>
                ) : (
                  shipment.events
                    .filter((event) => event.applied)
                    .map((event, idx, appliedEvents) => {
                      const isLatest = idx === appliedEvents.length - 1;
                      return (
                        <li key={event.id} className="relative">
                          <span
                            className={`absolute -left-[25px] top-1.5 h-2.5 w-2.5 ring-4 ring-white ${
                              isLatest ? "bg-zinc-950" : "bg-zinc-300"
                            }`}
                          />
                          <p
                            className={`text-sm ${
                              isLatest ? "font-black text-zinc-950" : "font-medium text-zinc-600"
                            }`}
                          >
                            {getShipmentStatusText(event.providerStatus)}
                          </p>
                          <p className="mt-0.5 text-xs text-zinc-400">
                            {formatDateTime(event.occurredAt)}
                          </p>
                        </li>
                      );
                    })
                )}
              </ol>
            </section>
          )}

          {/* 5. Payment Totals Footer */}
          <section className="bg-zinc-50/70 p-6 sm:px-8">
            <div className="ml-auto w-full space-y-2.5 text-sm sm:max-w-sm">
              <div className="flex justify-between text-zinc-600">
                <span>Tạm tính</span>
                <span className="font-semibold tabular-nums text-zinc-950">
                  {formatPrice(order.subtotalAmount)}
                </span>
              </div>
              <div className="flex justify-between text-zinc-600">
                <span>Phí giao hàng</span>
                <span className="font-semibold tabular-nums text-zinc-950">
                  {order.shippingFee === 0 ? (
                    <span className="font-bold text-emerald-700">Miễn phí</span>
                  ) : (
                    formatPrice(order.shippingFee)
                  )}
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
              <div className="flex items-end justify-between border-t-2 border-zinc-950 pt-4">
                <span className="text-xs font-black uppercase tracking-[0.14em] text-zinc-950">
                  Tổng cộng
                </span>
                <span className="text-2xl font-black tabular-nums tracking-tight text-zinc-950">
                  {formatPrice(order.finalAmount)}
                </span>
              </div>
            </div>
          </section>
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
