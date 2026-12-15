import { useState, useEffect, useCallback } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import StarRating from "./StarRating";
import { ReviewService, type ReviewResponse } from "../../services/reviewService";
import toast from "react-hot-toast";
import { ImagePlus, Loader2, LogIn, PackageCheck, X } from "lucide-react";

interface ReviewFormProps {
  productId: number;
  onReviewSubmitted: () => void;
}

export default function ReviewForm({ productId, onReviewSubmitted }: ReviewFormProps) {
  const navigate = useNavigate();
  const location = useLocation();

  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [imageUrls, setImageUrls] = useState<string[]>([]);
  const [uploadingImages, setUploadingImages] = useState(false);
  const [loading, setLoading] = useState(false);

  const [canReview, setCanReview] = useState(false);
  const [existingReview, setExistingReview] = useState<ReviewResponse | null>(null);
  const [isInitializing, setIsInitializing] = useState(true);

  const isLoggedIn = !!localStorage.getItem("token");

  // SD-10.1. Mở mục Đánh giá sản phẩm
  const checkReviewStatus = useCallback(async () => {
    try {
      // SD-10.2. GET /api/v1/reviews/product/{id}/can-review
      const resCanReview = await ReviewService.checkCanReview(productId);
      setCanReview(resCanReview);

      const resMyReview = await ReviewService.getMyReview(productId);
      if (resMyReview) {
        setExistingReview(resMyReview);
        setRating(resMyReview.rating);
        setComment(resMyReview.comment || "");
        setImageUrls(resMyReview.imageUrls || []);
      }
    } catch (error) {
      console.error(error);
    } finally {
      setIsInitializing(false);
    }
  }, [productId]);

  useEffect(() => {
    if (!isLoggedIn) {
      setIsInitializing(false);
      return;
    }
    void checkReviewStatus();
  }, [isLoggedIn, checkReviewStatus]);

  // SD-10.12. Chọn ảnh thực tế sản phẩm
  const handleImageSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(e.target.files || []);
    e.target.value = "";
    if (selectedFiles.length === 0) return;

    const remainingSlots = 5 - imageUrls.length;
    if (remainingSlots <= 0) {
      toast.error("Tối đa 5 hình ảnh cho mỗi đánh giá.");
      return;
    }

    const toUpload = selectedFiles.slice(0, remainingSlots);
    setUploadingImages(true);
    try {
      // SD-10.13. POST /api/v1/reviews/images
      const uploadedUrls = await ReviewService.uploadReviewImages(toUpload);
      // SD-10.19. Hiển thị ảnh đính kèm
      setImageUrls((prev) => [...prev, ...uploadedUrls].slice(0, 5));
      toast.success(`Đã tải lên ${uploadedUrls.length} ảnh đánh giá`);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(msg || "Không thể tải ảnh lên lúc này.");
    } finally {
      setUploadingImages(false);
    }
  };

  const handleRemoveImage = (index: number) => {
    setImageUrls((prev) => prev.filter((_, idx) => idx !== index));
  };

  // SD-10.20. Chọn sao, nhập nhận xét & nhấn Gửi
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isLoggedIn) {
      toast.error("Vui lòng đăng nhập để gửi đánh giá.");
      navigate("/login", { state: { from: location } });
      return;
    }

    if (rating === 0) {
      toast.error("Vui lòng chọn số sao đánh giá.");
      return;
    }

    try {
      setLoading(true);
      // SD-10.21. POST /api/v1/reviews
      await ReviewService.addOrUpdateReview({
        productId,
        rating,
        comment,
        imageUrls,
      });
      toast.success(existingReview ? "Cập nhật đánh giá thành công!" : "Gửi đánh giá thành công!");
      await checkReviewStatus();
      // SD-10.27. Hiển thị đánh giá & điểm sao mới
      onReviewSubmitted();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(msg || "Đã có lỗi xảy ra.");
    } finally {
      setLoading(false);
    }
  };

  if (isInitializing) {
    return (
      <div className="flex justify-center py-10">
        <Loader2 className="h-8 w-8 animate-spin text-zinc-400" />
      </div>
    );
  }

  if (!isLoggedIn) {
    return (
      <div className="bg-zinc-50 border border-zinc-200 rounded-xl p-6 sm:p-8 text-center space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-zinc-200 text-zinc-700">
          <LogIn className="h-6 w-6" />
        </div>
        <div>
          <h3 className="text-base sm:text-lg font-black uppercase text-zinc-950">
            Yêu cầu đăng nhập tài khoản
          </h3>
          <p className="mt-1.5 text-xs sm:text-sm text-zinc-600 max-w-md mx-auto leading-relaxed">
            Bạn cần đăng nhập tài khoản đã mua sản phẩm để hệ thống xác thực đơn hàng và cho phép viết đánh giá.
          </p>
        </div>
        <div className="pt-2 flex justify-center gap-3">
          <button
            type="button"
            onClick={onReviewSubmitted}
            className="px-5 py-2.5 bg-white border border-zinc-300 text-zinc-700 text-xs font-bold uppercase tracking-wider rounded-lg hover:bg-zinc-50 transition"
          >
            Đóng
          </button>
          <button
            type="button"
            onClick={() => navigate("/login", { state: { from: location } })}
            className="px-5 py-2.5 bg-zinc-950 text-white text-xs font-bold uppercase tracking-wider rounded-lg hover:bg-zinc-800 transition inline-flex items-center gap-1.5 shadow-sm"
          >
            <LogIn className="h-4 w-4" /> Đăng nhập ngay
          </button>
        </div>
      </div>
    );
  }

  // SD-10.8. Khóa form & thông báo điều kiện
  if (!canReview && !existingReview) {
    return (
      <div className="bg-zinc-50 border border-zinc-200 rounded-xl p-6 sm:p-8 text-center space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-700">
          <PackageCheck className="h-6 w-6" />
        </div>
        <div>
          <h3 className="text-base sm:text-lg font-black uppercase text-zinc-950">
            Chưa đủ điều kiện đánh giá
          </h3>
          <p className="mt-1.5 text-xs sm:text-sm text-zinc-600 max-w-md mx-auto leading-relaxed">
            Bạn chỉ có thể đánh giá sản phẩm sau khi đã đặt mua thành công và đơn hàng chuyển sang trạng thái{" "}
            <span className="font-bold text-zinc-900">Hoàn thành</span>.
          </p>
        </div>
        <div className="pt-2 flex justify-center gap-3">
          <button
            type="button"
            onClick={onReviewSubmitted}
            className="px-5 py-2.5 bg-white border border-zinc-300 text-zinc-700 text-xs font-bold uppercase tracking-wider rounded-lg hover:bg-zinc-50 transition"
          >
            Đóng
          </button>
          <button
            type="button"
            onClick={() => navigate("/orders")}
            className="px-5 py-2.5 bg-zinc-950 text-white text-xs font-bold uppercase tracking-wider rounded-lg hover:bg-zinc-800 transition shadow-sm"
          >
            Xem lịch sử đơn hàng
          </button>
        </div>
      </div>
    );
  }

  // SD-10.11. Hiển thị form chọn sao & nhận xét
  return (
    <div className="text-left">
      <h3 className="text-lg sm:text-xl font-black uppercase tracking-wide text-zinc-950 mb-6">
        {existingReview ? "Chỉnh sửa đánh giá của bạn" : "Viết đánh giá sản phẩm"}
      </h3>

      <form onSubmit={handleSubmit} className="space-y-5">
        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-zinc-700 mb-2">
            Mức độ hài lòng <span className="text-red-500">*</span>
          </label>
          <div className="flex items-center gap-3">
            <StarRating rating={rating} onRatingChange={setRating} size="lg" />
            <span className="text-xs font-bold text-zinc-700">
              {rating === 5 && "Tuyệt vời (5/5)"}
              {rating === 4 && "Rất tốt (4/5)"}
              {rating === 3 && "Hài lòng (3/5)"}
              {rating === 2 && "Chưa hài lòng (2/5)"}
              {rating === 1 && "Rất tệ (1/5)"}
            </span>
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-zinc-700 mb-2">
            Trải nghiệm & Cảm nhận thực tế
          </label>
          <textarea
            rows={4}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Chia sẻ về độ êm, form giày, chất lượng gia công, đóng gói hoặc giao hàng..."
            className="w-full px-4 py-3 bg-white border border-zinc-200 rounded-lg focus:ring-2 focus:ring-black focus:border-transparent transition-all resize-none text-xs sm:text-sm text-zinc-800"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-2">
            <label className="block text-xs font-bold uppercase tracking-wider text-zinc-700">
              Hình ảnh thực tế ({imageUrls.length}/5)
            </label>
            {imageUrls.length < 5 && (
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-bold text-zinc-700 transition hover:bg-zinc-50">
                {uploadingImages ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ImagePlus className="h-3.5 w-3.5" />}
                <span>Thêm ảnh</span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  disabled={uploadingImages}
                  onChange={handleImageSelect}
                  className="hidden"
                />
              </label>
            )}
          </div>
          {imageUrls.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {imageUrls.map((url, idx) => (
                <div key={`${url}-${idx}`} className="relative h-16 w-16 overflow-hidden rounded-lg border border-zinc-200 bg-zinc-50">
                  <img src={url} alt={`Ảnh ${idx + 1}`} className="h-full w-full object-cover" />
                  <button
                    type="button"
                    onClick={() => handleRemoveImage(idx)}
                    className="absolute right-0.5 top-0.5 rounded-full bg-black/70 p-0.5 text-white hover:bg-red-600"
                    aria-label="Xóa ảnh"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex gap-3 justify-end pt-3 border-t border-zinc-100">
          <button
            type="button"
            onClick={onReviewSubmitted}
            className="px-5 py-2.5 bg-zinc-100 text-zinc-700 text-xs font-bold uppercase tracking-wider rounded-lg hover:bg-zinc-200 transition-colors"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={loading || uploadingImages || rating === 0}
            className="px-6 py-2.5 bg-zinc-950 text-white text-xs font-bold uppercase tracking-wider rounded-lg hover:bg-zinc-800 disabled:bg-zinc-200 disabled:text-zinc-400 transition-colors flex items-center justify-center shadow-sm"
          >
            {loading && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
            {existingReview ? "Lưu thay đổi" : "Gửi đánh giá"}
          </button>
        </div>
      </form>
    </div>
  );
}
