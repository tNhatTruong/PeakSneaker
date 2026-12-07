import React, { useEffect, useState } from "react";
import { useLocation, Navigate, Link } from "react-router-dom";
import { ArrowRight, Check, Package, Receipt, ShieldCheck, ShoppingBag, Truck } from "lucide-react";
import { getOrderById, type OrderResponse } from "../../services/orderService";

interface OrderSuccessState {
  orderId?: number | string;
  paymentMethod?: string;
}

const formatPrice = (price: number) =>
  new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(price);

export const OrderSuccessPage: React.FC = () => {
  const location = useLocation();
  const state = location.state as OrderSuccessState | null;
  const [order, setOrder] = useState<OrderResponse | null>(null);

  const orderId = state?.orderId;
  const paymentMethod = state?.paymentMethod;

  useEffect(() => {
    if (!orderId) return;
    let active = true;
    getOrderById(Number(orderId))
      .then((data) => {
        if (active) setOrder(data);
      })
      .catch(() => {
        // Giữ chế độ hiển thị cơ bản bằng orderId nếu không lấy được chi tiết ngay
      });
    return () => {
      active = false;
    };
  }, [orderId]);

  if (!state || !orderId) {
    return <Navigate to="/" replace />;
  }

  const displayOrderCode = order?.orderCode || `#${orderId}`;
  const paymentMethodLabel =
    paymentMethod === "VNPAY"
      ? "Thanh toán trực tuyến VNPay"
      : "Thanh toán khi nhận hàng";
  const itemCount = order?.items
    ? order.items.reduce((sum, item) => sum + item.quantity, 0)
    : null;

  return (
    <main className="min-h-[calc(100dvh-72px)] bg-zinc-50 px-4 py-12 text-zinc-950 sm:px-6 lg:px-8 lg:py-16">
      <div className="mx-auto max-w-2xl">
        <section className="border border-zinc-200 bg-white">
          {/* Top hairline */}
          <div className="h-1 w-full bg-zinc-950" />

          {/* Editorial confirmation header */}
          <div className="border-b border-zinc-200 px-6 py-10 text-center sm:px-10">
            <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center border border-zinc-950 bg-zinc-950 text-white">
              <Check className="h-7 w-7" strokeWidth={2.5} />
            </div>
            <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-zinc-400">
              Xác nhận đơn hàng
            </p>
            <h1 className="mt-2 text-3xl font-black uppercase tracking-[-0.04em] text-zinc-950 sm:text-4xl">
              Đặt hàng thành công
            </h1>
            <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-zinc-500">
              Cảm ơn bạn đã tin chọn PeakSneaker. Đơn hàng của bạn đã được ghi nhận và đang chuyển đến bộ phận xử lý.
            </p>
          </div>

          {/* Receipt summary grid */}
          <div className="px-6 py-8 sm:px-10">
            <div className="grid grid-cols-1 gap-px bg-zinc-200 border border-zinc-200 sm:grid-cols-2">
              <div className="bg-white p-5">
                <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-zinc-400">
                  Mã đơn hàng
                </p>
                <p className="mt-1.5 font-mono text-lg font-black tracking-tight text-zinc-950">
                  {displayOrderCode}
                </p>
              </div>
              <div className="bg-white p-5">
                <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-zinc-400">
                  Phương thức thanh toán
                </p>
                <p className="mt-1.5 text-sm font-bold text-zinc-900">
                  {paymentMethodLabel}
                </p>
              </div>
              {order && (
                <>
                  <div className="bg-white p-5">
                    <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-zinc-400">
                      Tổng thanh toán
                    </p>
                    <p className="mt-1.5 text-lg font-black tabular-nums text-zinc-950">
                      {formatPrice(order.finalAmount)}
                    </p>
                  </div>
                  <div className="bg-white p-5">
                    <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-zinc-400">
                      Người nhận
                    </p>
                    <p className="mt-1.5 text-sm font-bold text-zinc-900">
                      {order.shippingName}
                      {itemCount !== null && (
                        <span className="ml-2 font-normal text-zinc-500">
                          · {itemCount} sản phẩm
                        </span>
                      )}
                    </p>
                  </div>
                </>
              )}
            </div>

            {/* Process steps */}
            <div className="mt-8 border border-zinc-200 bg-zinc-50 p-5 sm:p-6">
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-zinc-500">
                Tiến trình tiếp theo
              </p>
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center border border-zinc-950 bg-zinc-950 text-white">
                    <ShieldCheck className="h-3.5 w-3.5" />
                  </div>
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wide text-zinc-950">
                      Xác nhận
                    </p>
                    <p className="mt-0.5 text-xs leading-5 text-zinc-500">
                      Kiểm tra tồn kho và thông tin giao nhận.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center border border-zinc-300 bg-white text-zinc-700">
                    <Package className="h-3.5 w-3.5" />
                  </div>
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wide text-zinc-950">
                      Đóng gói
                    </p>
                    <p className="mt-0.5 text-xs leading-5 text-zinc-500">
                      Kiểm định hộp giày và niêm phong tiêu chuẩn.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center border border-zinc-300 bg-white text-zinc-700">
                    <Truck className="h-3.5 w-3.5" />
                  </div>
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wide text-zinc-950">
                      Vận chuyển
                    </p>
                    <p className="mt-0.5 text-xs leading-5 text-zinc-500">
                      Theo dõi hành trình trực tiếp tại chi tiết đơn.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Actions */}
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link
                to={`/orders/${orderId}`}
                className="flex h-13 flex-1 items-center justify-center gap-2 bg-zinc-950 px-6 text-xs font-black uppercase tracking-[0.14em] text-white transition-colors hover:bg-red-600"
              >
                <Receipt className="h-4 w-4" />
                Xem chi tiết đơn hàng
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/shop"
                className="flex h-13 flex-1 items-center justify-center gap-2 border border-zinc-950 bg-white px-6 text-xs font-black uppercase tracking-[0.14em] text-zinc-950 transition-colors hover:bg-zinc-100"
              >
                <ShoppingBag className="h-4 w-4" />
                Tiếp tục mua sắm
              </Link>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
};
