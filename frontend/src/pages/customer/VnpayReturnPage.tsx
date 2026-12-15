import React, { useEffect, useRef, useState } from "react";
import { useLocation, Link } from "react-router-dom";
import { ArrowRight, Check, CreditCard, Loader2, Receipt, ShoppingBag, X } from "lucide-react";
import toast from "react-hot-toast";

import { useCart } from "../../context/CartContext";
import { useDelayedLoading } from "../../hooks/useDelayedLoading";
import apiClient from "../../services/api";
import { retryOrderPayment } from "../../services/orderService";

const formatPrice = (price: number) =>
  new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(price);

const getVnpayFailureMessage = (responseCode: string | null): string => {
  switch (responseCode) {
    case "24":
      return "Bạn đã hủy giao dịch trên cổng thanh toán VNPay. Bạn có thể thanh toán lại bất cứ lúc nào trong chi tiết đơn hàng.";
    case "15":
      return "Phiên giao dịch VNPay đã hết hạn. Vui lòng khởi tạo lại giao dịch mới để hoàn tất thanh toán.";
    case "51":
      return "Tài khoản không đủ số dư để thực hiện giao dịch. Vui lòng kiểm tra lại và thử thanh toán lại.";
    case "65":
      return "Tài khoản đã vượt quá hạn mức giao dịch trong ngày.";
    case "75":
      return "Ngân hàng thanh toán đang bảo trì. Vui lòng thử lại sau ít phút.";
    case "71":
      return "Cổng thanh toán thử nghiệm chưa được kích hoạt hoặc đang được cập nhật cấu hình.";
    default:
      return "Giao dịch chưa hoàn tất hoặc đã bị từ chối. Bạn có thể bấm thanh toán lại hoặc kiểm tra đơn hàng của mình.";
  }
};

export const VnpayReturnPage: React.FC = () => {
  const location = useLocation();
  const { fetchCart } = useCart();
  const [status, setStatus] = useState<"loading" | "success" | "error">("loading");
  const [message, setMessage] = useState("Đang xác thực kết quả thanh toán...");
  const [txnRef, setTxnRef] = useState<string>("");
  const [amount, setAmount] = useState<number>(0);
  const [orderId, setOrderId] = useState<number | null>(null);
  const [retrying, setRetrying] = useState(false);
  const verifiedSearchRef = useRef<string | null>(null);
  const fetchCartRef = useRef(fetchCart);

  useEffect(() => {
    fetchCartRef.current = fetchCart;
  }, [fetchCart]);

  const showLoading = useDelayedLoading(status === "loading");

  // SD-07.17. Chuyển hướng về /vnpay-return / SD-07.18. Mở trang kết quả thanh toán / SD-06.27. paymentResult
  useEffect(() => {
    if (verifiedSearchRef.current === location.search) {
      return;
    }
    verifiedSearchRef.current = location.search;

    const searchParams = new URLSearchParams(location.search);

    const vnpAmount = searchParams.get("vnp_Amount");
    const vnpTxnRef = searchParams.get("vnp_TxnRef");
    const vnpResponseCode = searchParams.get("vnp_ResponseCode");

    if (vnpTxnRef) setTxnRef(vnpTxnRef);
    if (vnpAmount) setAmount(Number(vnpAmount) / 100);

    if (!vnpAmount) {
      setStatus("error");
      setMessage("Không tìm thấy thông tin giao dịch hợp lệ.");
      return;
    }

    const verifyPayment = async () => {
      try {
        // SD-07.19. GET /api/v1/payment/vnpay-return
        const response = await apiClient.get<{ status: string; data?: string | null }>(
          `/payment/vnpay-return${location.search}`
        );

        const parsedOrderId = response.data ? Number(response.data) : null;
        if (parsedOrderId && Number.isFinite(parsedOrderId)) {
          setOrderId(parsedOrderId);
        }

        // SD-07.23. Hiển thị kết quả / nút Thanh toán lại / SD-06.28. Hiển thị kết quả giao dịch
        if (response.status === "success") {
          setStatus("success");
          setMessage("Giao dịch đã được xác nhận. Đơn hàng của bạn đang được chuẩn bị.");
          void fetchCartRef.current();
        } else {
          setStatus("error");
          setMessage(getVnpayFailureMessage(vnpResponseCode));
        }
      } catch (err: unknown) {
        const errorOrderId =
          typeof err === "object" && err !== null && "response" in err
            ? (err as { response?: { data?: { data?: string | null } } }).response?.data?.data
            : null;
        if (errorOrderId && Number.isFinite(Number(errorOrderId))) {
          setOrderId(Number(errorOrderId));
        }
        setStatus("error");
        setMessage(getVnpayFailureMessage(vnpResponseCode));
      }
    };

    void verifyPayment();
  }, [location.search]);

  // SD-07.24. Nhấn Thanh toán lại VNPay
  const handleRetryPayment = async () => {
    if (!orderId) return;
    setRetrying(true);
    try {
      // SD-07.25. POST /api/v1/orders/{id}/retry-payment
      const res = await retryOrderPayment(orderId);
      if (res.paymentUrl) {
        toast.success("Đang chuyển hướng đến cổng thanh toán VNPay...");
        // SD-07.33. Chuyển hướng sang cổng VNPay
        window.location.href = res.paymentUrl;
      } else {
        toast.error("Không thể khởi tạo phiên thanh toán mới.");
      }
    } catch (err: unknown) {
      const errMsg =
        typeof err === "object" && err !== null && "response" in err
          ? (err as { response?: { data?: { message?: string } } }).response?.data?.message
          : null;
      toast.error(errMsg || "Không thể khởi tạo lại thanh toán VNPay.");
    } finally {
      setRetrying(false);
    }
  };

  return (
    <main className="min-h-[calc(100dvh-72px)] bg-zinc-50 px-4 py-12 text-zinc-950 sm:px-6 lg:px-8 lg:py-16">
      <div className="mx-auto max-w-2xl">
        {status === "loading" && !showLoading ? (
          <div className="min-h-[360px]" />
        ) : (
          <section className="border border-zinc-200 bg-white">
            <div
              className={`h-1 w-full ${
                status === "error" ? "bg-red-600" : "bg-zinc-950"
              }`}
            />

            {status === "loading" && (
              <div className="px-6 py-20 text-center sm:px-10">
                <Loader2 className="mx-auto h-8 w-8 animate-spin text-zinc-950" strokeWidth={1.75} />
                <p className="mt-5 text-xs font-bold uppercase tracking-[0.2em] text-zinc-400">
                  VNPay
                </p>
                <h1 className="mt-2 text-2xl font-black uppercase tracking-[-0.03em] text-zinc-950">
                  Đang xác thực giao dịch
                </h1>
                <p className="mt-2 text-sm text-zinc-500">{message}</p>
              </div>
            )}

            {status === "success" && (
              <>
                <div className="border-b border-zinc-200 px-6 py-10 text-center sm:px-10">
                  <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center border border-zinc-950 bg-zinc-950 text-white">
                    <Check className="h-7 w-7" strokeWidth={2.5} />
                  </div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-zinc-400">
                    Xác nhận thanh toán
                  </p>
                  <h1 className="mt-2 text-3xl font-black uppercase tracking-[-0.04em] text-zinc-950 sm:text-4xl">
                    Thanh toán thành công
                  </h1>
                  <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-zinc-500">
                    {message}
                  </p>
                </div>

                <div className="px-6 py-8 sm:px-10">
                  <div className="grid grid-cols-1 gap-px border border-zinc-200 bg-zinc-200 sm:grid-cols-2">
                    <div className="bg-white p-5">
                      <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-zinc-400">
                        Mã giao dịch
                      </p>
                      <p className="mt-1.5 font-mono text-base font-black text-zinc-950">
                        {txnRef || "---"}
                      </p>
                    </div>
                    <div className="bg-white p-5">
                      <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-zinc-400">
                        Số tiền thanh toán
                      </p>
                      <p className="mt-1.5 text-lg font-black tabular-nums text-zinc-950">
                        {formatPrice(amount)}
                      </p>
                    </div>
                    <div className="flex items-center justify-between bg-white p-5 sm:col-span-2">
                      <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-zinc-400">
                        Cổng thanh toán
                      </span>
                      <span className="text-sm font-bold text-zinc-900">VNPay</span>
                    </div>
                  </div>

                  <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                    <Link
                      to={orderId ? `/orders/${orderId}` : "/orders"}
                      replace
                      className="flex h-13 flex-1 items-center justify-center gap-2 bg-zinc-950 px-6 text-xs font-black uppercase tracking-[0.14em] text-white transition-colors hover:bg-red-600"
                    >
                      <Receipt className="h-4 w-4" />
                      {orderId ? "Xem chi tiết đơn hàng" : "Đơn hàng của tôi"}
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
              </>
            )}

            {status === "error" && (
              <>
                <div className="border-b border-zinc-200 px-6 py-10 text-center sm:px-10">
                  <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center border border-red-200 bg-red-50 text-red-600">
                    <X className="h-7 w-7" strokeWidth={2.5} />
                  </div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-red-500">
                    Thanh toán chưa thành công
                  </p>
                  <h1 className="mt-2 text-3xl font-black uppercase tracking-[-0.04em] text-zinc-950 sm:text-4xl">
                    Giao dịch thất bại
                  </h1>
                  <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-zinc-500">
                    {message}
                  </p>
                </div>

                <div className="px-6 py-8 sm:px-10">
                  <div className="flex flex-col gap-3 sm:flex-row">
                    {orderId ? (
                      <button
                        type="button"
                        onClick={() => void handleRetryPayment()}
                        disabled={retrying}
                        className="flex h-13 flex-1 items-center justify-center gap-2 bg-zinc-950 px-6 text-xs font-black uppercase tracking-[0.14em] text-white transition-colors hover:bg-red-600 disabled:opacity-50"
                      >
                        {retrying ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <CreditCard className="h-4 w-4" />
                        )}
                        {retrying ? "Đang chuyển hướng..." : "Thanh toán lại ngay"}
                      </button>
                    ) : (
                      <Link
                        to="/orders"
                        className="flex h-13 flex-1 items-center justify-center gap-2 bg-zinc-950 px-6 text-xs font-black uppercase tracking-[0.14em] text-white transition-colors hover:bg-red-600"
                      >
                        <Receipt className="h-4 w-4" />
                        Đơn hàng của tôi
                      </Link>
                    )}
                    <Link
                      to={orderId ? `/orders/${orderId}` : "/shop"}
                      replace
                      className="flex h-13 flex-1 items-center justify-center gap-2 border border-zinc-950 bg-white px-6 text-xs font-black uppercase tracking-[0.14em] text-zinc-950 transition-colors hover:bg-zinc-100"
                    >
                      {orderId ? "Xem chi tiết đơn hàng" : "Tiếp tục mua sắm"}
                    </Link>
                  </div>
                </div>
              </>
            )}
          </section>
        )}
      </div>
    </main>
  );
};
