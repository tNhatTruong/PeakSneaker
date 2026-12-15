import { ArrowRight, Loader2, Minus, PackageCheck, Plus, ShieldCheck, ShoppingBag, Trash2, Truck } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Link, useNavigate } from "react-router-dom";
import PageBackButton from "../../components/common/PageBackButton";
import { useCart } from "../../context/CartContext";
import { useConfirm } from "../../hooks/useConfirm";
import { useDelayedLoading } from "../../hooks/useDelayedLoading";
import { CartService, type CartItemResponse, type CartResponse } from "../../services/cartService";
import { ProductService, type ProductVariantResponse } from "../../services/productService";

const FREE_SHIPPING_THRESHOLD = 2_000_000;

const formatPrice = (price: number) =>
  new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(price);

const getApiError = (error: unknown, fallback: string) => {
  if (typeof error === "object" && error !== null && "response" in error) {
    const res = (error as { response?: { status?: number; data?: { message?: unknown } } }).response;
    if (typeof res?.data?.message === "string" && res.data.message.trim()) {
      return res.data.message;
    }
  }
  return fallback;
};

const getHttpStatus = (error: unknown): number | undefined => {
  if (typeof error === "object" && error !== null && "response" in error) {
    return (error as { response?: { status?: number } }).response?.status;
  }
  return undefined;
};

const sortSizes = (variants: ProductVariantResponse[]) =>
  [...variants].sort((a, b) => {
    const numA = Number(a.size);
    const numB = Number(b.size);
    if (!Number.isNaN(numA) && !Number.isNaN(numB)) return numA - numB;
    return a.size.localeCompare(b.size);
  });

export default function CartPage() {
  const [cart, setCart] = useState<CartResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const showLoading = useDelayedLoading(loading);
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [clearingAll, setClearingAll] = useState(false);
  const [variantsByProduct, setVariantsByProduct] = useState<Record<number, ProductVariantResponse[]>>({});
  const { fetchCart: syncHeaderCart } = useCart();
  const { confirm } = useConfirm();
  const navigate = useNavigate();

  const fetchCart = useCallback(async () => {
    try {
      setCart(await CartService.getCart());
    } catch (error: unknown) {
      if (getHttpStatus(error) === 401) {
        toast.error("Vui lòng đăng nhập để xem giỏ hàng");
        navigate("/login");
      } else {
        toast.error("Không thể tải giỏ hàng");
      }
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    void fetchCart();
  }, [fetchCart]);

  // Nạp danh sách biến thể cho từng sản phẩm trong giỏ để hỗ trợ đổi Màu / Size trực tiếp
  useEffect(() => {
    const productIds = Array.from(new Set((cart?.items || []).map((item) => item.productId)));
    const missingIds = productIds.filter((pid) => !(pid in variantsByProduct));
    if (missingIds.length === 0) return;

    let cancelled = false;
    Promise.all(
      missingIds.map(async (pid) => {
        try {
          const detail = await ProductService.getProductById(pid);
          return [pid, (detail.variants || []) as ProductVariantResponse[]] as const;
        } catch {
          return [pid, [] as ProductVariantResponse[]] as const;
        }
      }),
    ).then((entries) => {
      if (cancelled) return;
      setVariantsByProduct((prev) => {
        const next = { ...prev };
        for (const [pid, list] of entries) {
          next[pid] = list;
        }
        return next;
      });
    });

    return () => {
      cancelled = true;
    };
  }, [cart?.items, variantsByProduct]);

  // SD-05.16. Đổi số lượng hoặc màu/size tại giỏ
  const updateQuantity = async (item: CartItemResponse, quantity: number) => {
    if (quantity < 1) return;
    setUpdatingId(item.id);
    try {
      // SD-05.17. PUT /api/v1/cart/items/{itemId}
      await CartService.updateCartItem(item.id, quantity);
      // SD-05.25. Cập nhật dòng hàng & tổng tiền
      await Promise.all([fetchCart(), syncHeaderCart()]);
    } catch (error: unknown) {
      toast.error(getApiError(error, "Không thể cập nhật số lượng"));
    } finally {
      setUpdatingId(null);
    }
  };

  // SD-05.16. Đổi số lượng hoặc màu/size tại giỏ
  const changeVariant = async (item: CartItemResponse, targetVariant: ProductVariantResponse) => {
    if (targetVariant.id === item.variantId) return;
    if (targetVariant.stock <= 0) {
      toast.error("Phân loại này hiện đã hết hàng.");
      return;
    }
    const nextQty = Math.min(item.quantity, targetVariant.stock);
    setUpdatingId(item.id);
    try {
      // SD-05.17. PUT /api/v1/cart/items/{itemId}
      await CartService.updateCartItem(item.id, nextQty, targetVariant.id);
      // SD-05.25. Cập nhật dòng hàng & tổng tiền
      await Promise.all([fetchCart(), syncHeaderCart()]);
      if (nextQty < item.quantity) {
        toast.success(`Đã đổi sang ${targetVariant.color} / Size ${targetVariant.size} (điều chỉnh SL còn ${nextQty} theo tồn kho).`);
      } else {
        toast.success(`Đã đổi phân loại sang ${targetVariant.color} / Size ${targetVariant.size}.`);
      }
    } catch (error: unknown) {
      toast.error(getApiError(error, "Không thể đổi phân loại sản phẩm."));
    } finally {
      setUpdatingId(null);
    }
  };

  const handleColorChange = (item: CartItemResponse, newColor: string) => {
    const productVariants = variantsByProduct[item.productId] || [];
    const colorVariants = sortSizes(productVariants.filter((v) => v.color === newColor));
    const sameSizeInStock = colorVariants.find((v) => v.size === item.size && v.stock > 0);
    const firstInStock = colorVariants.find((v) => v.stock > 0);
    const target = sameSizeInStock || firstInStock;
    if (!target) {
      toast.error(`Màu ${newColor} hiện đã hết hàng.`);
      return;
    }
    void changeVariant(item, target);
  };

  const handleSizeChange = (item: CartItemResponse, newSize: string) => {
    const productVariants = variantsByProduct[item.productId] || [];
    const target = productVariants.find((v) => v.color === item.color && v.size === newSize);
    if (!target) return;
    void changeVariant(item, target);
  };

  // SD-05.26. Nhấn Xóa sản phẩm khỏi giỏ
  const removeItem = async (itemId: number) => {
    setUpdatingId(itemId);
    try {
      // SD-05.27. DELETE /api/v1/cart/items/{itemId}
      await CartService.removeCartItem(itemId);
      // SD-05.33. Làm mới danh sách giỏ hàng
      await Promise.all([fetchCart(), syncHeaderCart()]);
      toast.success("Đã xóa sản phẩm khỏi giỏ hàng");
    } catch {
      toast.error("Không thể xóa sản phẩm");
    } finally {
      setUpdatingId(null);
    }
  };

  const handleClearAll = async () => {
    const accepted = await confirm({
      title: "Làm trống giỏ hàng",
      message: "Bạn có chắc muốn xóa toàn bộ sản phẩm trong giỏ hàng?",
      confirmLabel: "Xóa tất cả",
      tone: "danger",
    });
    if (!accepted) return;
    setClearingAll(true);
    try {
      await CartService.clearCart();
      await Promise.all([fetchCart(), syncHeaderCart()]);
      toast.success("Đã làm trống giỏ hàng");
    } catch {
      toast.error("Không thể làm trống giỏ hàng");
    } finally {
      setClearingAll(false);
    }
  };

  if (loading) {
    if (!showLoading) return <main className="min-h-[65vh] bg-zinc-50" />;
    return (
      <div className="grid min-h-[65vh] place-items-center bg-zinc-50">
        <div className="text-center">
          <Loader2 className="mx-auto h-7 w-7 animate-spin" />
          <p className="mt-3 text-xs text-zinc-500">Đang tải giỏ hàng...</p>
        </div>
      </div>
    );
  }

  const items = cart?.items || [];
  const subtotal = cart?.totalPrice || 0;
  const remainingForFreeShip = Math.max(0, FREE_SHIPPING_THRESHOLD - subtotal);
  const freeShipProgress = Math.min(100, Math.round((subtotal / FREE_SHIPPING_THRESHOLD) * 100));

  return (
    <main className="min-h-[calc(100dvh-72px)] bg-zinc-50 px-4 py-8 text-zinc-950 sm:px-6 lg:px-8 lg:py-12">
      <div className="mx-auto max-w-7xl">
        <PageBackButton fallbackTo="/shop" label="Tiếp tục mua sắm" />
        <header className="mt-8 flex flex-col gap-4 border-b border-zinc-200 pb-8 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-3xl font-black uppercase tracking-[-0.04em] sm:text-4xl">Giỏ hàng</h1>
            <p className="mt-2 text-sm text-zinc-500">{cart?.totalQuantity || 0} sản phẩm đang chờ bạn hoàn tất đơn hàng.</p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            {items.length > 0 && (
              <button
                type="button"
                onClick={handleClearAll}
                disabled={clearingAll}
                className="inline-flex items-center gap-1.5 border border-zinc-300 bg-white px-3.5 py-2 text-xs font-bold uppercase tracking-wider text-zinc-600 transition hover:border-red-500 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
              >
                {clearingAll ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                Xóa tất cả
              </button>
            )}
            <div className="flex items-center gap-2 text-sm font-semibold text-zinc-600">
              <ShieldCheck className="h-5 w-5" /> Thanh toán an toàn
            </div>
          </div>
        </header>

        {items.length === 0 ? (
          <section className="mt-10 border border-dashed border-zinc-300 bg-white px-6 py-20 text-center">
            <ShoppingBag className="mx-auto h-12 w-12 text-zinc-300" />
            <h2 className="mt-5 text-2xl font-black uppercase">Giỏ hàng đang trống</h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-zinc-500">
              Khám phá các sản phẩm mới và chọn đúng màu sắc, kích cỡ dành cho bạn.
            </p>
            <Link
              to="/shop"
              className="mt-7 inline-flex h-12 items-center gap-2 bg-zinc-950 px-6 text-sm font-black uppercase tracking-wide text-white hover:bg-red-600"
            >
              Khám phá sản phẩm <ArrowRight className="h-4 w-4" />
            </Link>
          </section>
        ) : (
          <div className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
            <section className="space-y-4" aria-label="Sản phẩm trong giỏ hàng">
              {items.map((item) => {
                const productVariants = variantsByProduct[item.productId] || [];
                const distinctColors = Array.from(new Set(productVariants.map((v) => v.color)));
                const sizesForColor = sortSizes(productVariants.filter((v) => v.color === item.color));
                const isBusy = updatingId === item.id;

                return (
                  <article
                    key={item.id}
                    className="grid gap-5 border border-zinc-200 bg-white p-4 sm:grid-cols-[120px_minmax(0,1fr)] sm:p-5 md:grid-cols-[140px_minmax(0,1fr)_auto]"
                  >
                    <Link to={`/products/${item.productId}`} className="aspect-square overflow-hidden bg-zinc-100">
                      {item.productThumbnail ? (
                        <img
                          src={item.productThumbnail}
                          alt={item.productName}
                          className="h-full w-full object-contain transition-transform hover:scale-105"
                        />
                      ) : (
                        <ShoppingBag className="m-auto h-full w-10 text-zinc-300" />
                      )}
                    </Link>
                    <div className="flex min-w-0 flex-col justify-between gap-4">
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                          SKU: {item.sku || `#${item.variantId}`}
                        </p>
                        <Link to={`/products/${item.productId}`} className="mt-1 block text-lg font-black leading-tight hover:underline">
                          {item.productName}
                        </Link>
                        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs font-semibold text-zinc-700">
                          {distinctColors.length > 1 ? (
                            <label className="inline-flex items-center gap-1.5 border border-zinc-200 bg-zinc-50 px-2.5 py-1">
                              <span className="text-zinc-500">Màu:</span>
                              <select
                                value={item.color}
                                disabled={isBusy}
                                onChange={(e) => handleColorChange(item, e.target.value)}
                                className="bg-transparent font-bold text-zinc-900 outline-none cursor-pointer disabled:opacity-50"
                              >
                                {distinctColors.map((color) => {
                                  const hasStock = productVariants.some((v) => v.color === color && v.stock > 0);
                                  return (
                                    <option key={color} value={color} disabled={!hasStock && color !== item.color}>
                                      {color}{!hasStock ? " (Hết hàng)" : ""}
                                    </option>
                                  );
                                })}
                              </select>
                            </label>
                          ) : (
                            <span className="border border-zinc-200 px-3 py-1.5">Màu: {item.color}</span>
                          )}

                          {sizesForColor.length > 1 ? (
                            <label className="inline-flex items-center gap-1.5 border border-zinc-200 bg-zinc-50 px-2.5 py-1">
                              <span className="text-zinc-500">Size:</span>
                              <select
                                value={item.size}
                                disabled={isBusy}
                                onChange={(e) => handleSizeChange(item, e.target.value)}
                                className="bg-transparent font-bold text-zinc-900 outline-none cursor-pointer disabled:opacity-50"
                              >
                                {sizesForColor.map((v) => (
                                  <option key={v.id} value={v.size} disabled={v.stock <= 0 && v.id !== item.variantId}>
                                    {v.size}{v.stock <= 0 ? " (Hết hàng)" : ` (Còn ${v.stock})`}
                                  </option>
                                ))}
                              </select>
                            </label>
                          ) : (
                            <span className="border border-zinc-200 px-3 py-1.5">Size: {item.size}</span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="inline-flex h-10 items-center border border-zinc-300">
                          <button
                            type="button"
                            onClick={() => void updateQuantity(item, item.quantity - 1)}
                            disabled={item.quantity <= 1 || isBusy}
                            className="grid h-full w-10 place-items-center hover:bg-zinc-100 disabled:opacity-30"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="grid h-full min-w-10 place-items-center border-x border-zinc-300 text-sm font-bold">
                            {isBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => void updateQuantity(item, item.quantity + 1)}
                            disabled={isBusy || (typeof item.stockQuantity === "number" && item.stockQuantity > 0 && item.quantity >= item.stockQuantity)}
                            className="grid h-full w-10 place-items-center hover:bg-zinc-100 disabled:opacity-30"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => void removeItem(item.id)}
                          disabled={isBusy}
                          className="inline-flex h-10 items-center gap-2 px-3 text-xs font-bold text-zinc-500 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-4 w-4" /> Xóa
                        </button>
                      </div>
                    </div>
                    <div className="text-left sm:col-start-2 md:col-auto md:text-right">
                      <p className="text-lg font-black">{formatPrice(item.subtotal || item.totalPrice || item.price * item.quantity)}</p>
                      <p className="mt-1 text-xs text-zinc-400">{formatPrice(item.price)} / sản phẩm</p>
                    </div>
                  </article>
                );
              })}
            </section>

            <aside className="h-fit border border-zinc-200 bg-white p-6 lg:sticky lg:top-24">
              <h2 className="text-2xl font-black uppercase">Tóm tắt đơn hàng</h2>
              <div className="mt-4 rounded-lg border border-zinc-200 bg-zinc-50 p-3.5">
                <div className="flex items-center justify-between text-xs font-semibold">
                  {remainingForFreeShip === 0 ? (
                    <span className="text-emerald-700">Đã đủ điều kiện miễn phí vận chuyển!</span>
                  ) : (
                    <span className="text-zinc-700">
                      Mua thêm <strong className="text-zinc-950">{formatPrice(remainingForFreeShip)}</strong> để miễn phí giao hàng
                    </span>
                  )}
                  <span className="font-mono text-[11px] text-zinc-500">{freeShipProgress}%</span>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-zinc-200">
                  <div
                    className={`h-full rounded-full transition-all ${remainingForFreeShip === 0 ? "bg-emerald-600" : "bg-zinc-900"}`}
                    style={{ width: `${freeShipProgress}%` }}
                  />
                </div>
              </div>
              <div className="mt-5 space-y-4 border-y border-zinc-200 py-5 text-sm">
                <div className="flex justify-between text-zinc-600">
                  <span>Tạm tính ({cart?.totalQuantity} sản phẩm)</span>
                  <strong className="text-zinc-950">{formatPrice(subtotal)}</strong>
                </div>
                <div className="flex justify-between text-zinc-600">
                  <span>Phí vận chuyển</span>
                  <span className={remainingForFreeShip === 0 ? "font-bold text-emerald-700" : ""}>
                    {remainingForFreeShip === 0 ? "Miễn phí" : "Tính ở bước tiếp theo"}
                  </span>
                </div>
              </div>
              <div className="flex items-end justify-between py-5">
                <span className="font-black uppercase">Tạm tính</span>
                <span className="text-2xl font-black">{formatPrice(subtotal)}</span>
              </div>
              <button
                type="button"
                onClick={() => navigate("/checkout")}
                className="flex h-14 w-full items-center justify-center gap-2 bg-zinc-950 px-5 text-sm font-black uppercase tracking-wide text-white transition hover:bg-red-600"
              >
                Tiến hành thanh toán <ArrowRight className="h-4 w-4" />
              </button>
              <div className="mt-6 grid gap-3 border-t border-zinc-200 pt-5 text-xs text-zinc-500">
                <p className="flex items-center gap-2">
                  <PackageCheck className="h-4 w-4 text-zinc-900" /> Kiểm tra tồn kho trước khi xác nhận
                </p>
                <p className="flex items-center gap-2">
                  <Truck className="h-4 w-4 text-zinc-900" /> Theo dõi vận chuyển sau khi đặt hàng
                </p>
              </div>
            </aside>
          </div>
        )}
      </div>
    </main>
  );
}
