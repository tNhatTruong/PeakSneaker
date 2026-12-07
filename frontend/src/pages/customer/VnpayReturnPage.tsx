import React, { useEffect, useState } from "react";
import { useLocation, useNavigate, Link } from "react-router-dom";
import { ArrowRight, Check, Loader2, Receipt, ShoppingBag, X } from "lucide-react";

import { useCart } from "../../context/CartContext";
import { useDelayedLoading } from "../../hooks/useDelayedLoading";
import apiClient from "../../services/api";

const formatPrice = (price: number) =>
  new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(price);

export const VnpayReturnPage: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { fetchCart } = useCart();
  const [status, setStatus] = useState<"loading" | "success" | "error">("loading");
  const [message, setMessage] = useState("Đang xác thực kết quả thanh toán...");
  const [txnRef, setTxnRef] = useState<string>("");
  const [amount, setAmount] = useState<number>(0);

  const showLoading = useDelayedLoading(status === "loading");

  useEffect(() => {
    const searchParams = new URLSearchParams(location.search);

    const vnpAmount = searchParams.get("vnp_Amount");
    const vnpTxnRef = searchParams.get("vnp_TxnRef");

    if (vnpTxnRef) setTxnRef(vnpTxnRef);
    if (vnpAmount) setAmount(Number(vnpAmount) / 100);

    if (!vnpAmount) {
      setStatus("error");
      setMessage("Không tìm thấy thông tin giao dịch hợp lệ.");
      return;
    }

    const verifyPayment = async () => {
      try {
        const response = await apiClient.get<{ status: string }>(
          `/payment/vnpay-return${location.search}`
        );

        if (response.status === "success") {
          setStatus("success");
          setMessage("Giao dịch đã được xác nhận. Đơn hàng của bạn đang được chuẩn bị.");
          fetchCart();
        } else {
          setStatus("error");
          setMessage("Thanh toán chưa hoàn tất hoặc đã bị từ chối bởi cổng thanh toán.");
        }
      } catch {
        setStatus("error");
        setMessage("Giao dịch đã bị hủy hoặc chữ ký xác thực không hợp lệ.");
      }
    };

    verifyPayment();
  }, [location.search, fetchCart]);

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
                    <div className="bg-white p-5 sm:col-span-2 flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-zinc-400">
                        Cổng thanh toán
                      </span>
                      <span className="text-sm font-bold text-zinc-900">VNPay</span>
                    </div>
                  </div>

                  <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                    <Link
                      to="/orders"
                      className="flex h-13 flex-1 items-center justify-center gap-2 bg-zinc-950 px-6 text-xs font-black uppercase tracking-[0.14em] text-white transition-colors hover:bg-red-600"
                    >
                      <Receipt className="h-4 w-4" />
                      Đơn hàng của tôi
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
                    <button
                      type="button"
                      onClick={() => navigate(-1)}
                      className="flex h-13 flex-1 items-center justify-center gap-2 bg-zinc-950 px-6 text-xs font-black uppercase tracking-[0.14em] text-white transition-colors hover:bg-red-600"
                    >
                      Thử lại
                    </button>
                    <Link
                      to="/orders"
                      className="flex h-13 flex-1 items-center justify-center gap-2 border border-zinc-950 bg-white px-6 text-xs font-black uppercase tracking-[0.14em] text-zinc-950 transition-colors hover:bg-zinc-100"
                    >
                      Xem lịch sử đơn hàng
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
