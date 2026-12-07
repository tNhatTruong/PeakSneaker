import { ArrowLeft, Compass, Home } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";

export default function NotFoundPage() {
  const navigate = useNavigate();

  return (
    <main className="min-h-[72vh] bg-zinc-50 px-4 py-16 flex items-center justify-center">
      <div className="max-w-xl w-full rounded-2xl border border-zinc-200 bg-white p-8 sm:p-12 text-center shadow-sm">
        <span className="inline-flex items-center rounded-full border border-zinc-200 bg-zinc-100 px-3.5 py-1 text-xs font-black uppercase tracking-widest text-zinc-700">
          Lỗi 404
        </span>
        <h1 className="mt-5 text-5xl sm:text-6xl font-black tracking-tighter text-zinc-950">
          404
        </h1>
        <p className="mt-3 text-lg sm:text-xl font-black uppercase tracking-tight text-zinc-900">
          Không tìm thấy trang bạn yêu cầu
        </p>
        <p className="mt-2 text-sm text-zinc-500 leading-relaxed">
          Đường dẫn có thể đã bị thay đổi, sản phẩm ngừng kinh doanh hoặc địa chỉ URL không chính xác.
        </p>

        <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-lg border border-zinc-300 bg-white px-5 py-3 text-xs font-bold uppercase tracking-wider text-zinc-800 transition hover:bg-zinc-50"
          >
            <ArrowLeft className="h-4 w-4" />
            Quay lại
          </button>
          <Link
            to="/"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-lg border border-zinc-900 bg-white px-5 py-3 text-xs font-bold uppercase tracking-wider text-zinc-900 transition hover:bg-zinc-100"
          >
            <Home className="h-4 w-4" />
            Trang chủ
          </Link>
          <Link
            to="/shop"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-lg bg-zinc-950 px-5 py-3 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-red-600"
          >
            <Compass className="h-4 w-4" />
            Khám phá cửa hàng
          </Link>
        </div>
      </div>
    </main>
  );
}
