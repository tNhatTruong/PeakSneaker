import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronDown, SlidersHorizontal } from 'lucide-react';

interface AdminStickyFilterProps {
  title?: string;
  subtitle?: string;
  icon?: ReactNode;
  activeCount?: number;
  onReset?: () => void;
  defaultOpen?: boolean;
  className?: string;
  children: ReactNode;
}

function findAdminScrollContainer(): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  return document.querySelector<HTMLElement>('[data-admin-scroll-container]');
}

/**
 * Bộ lọc ghim đầu trang mượt mà (Zero Layout Shift):
 * - Khi cuộn xuống: thanh tiêu đề ghim lại ở đầu màn hình còn phần nội dung bộ lọc trượt tự nhiên
 *   xuống dưới thanh tiêu đề, mờ dần và bị che khuất từ từ từng pixel (không giật màn hình).
 * - Khi cuộn ngược lên đầu trang: nội dung bộ lọc tự lộ dần trở lại đúng trạng thái trước đó.
 * - Khi đang cuộn ở dưới mà bấm mở: bộ lọc trượt mở dạng lớp nổi ngay dưới thanh tiêu đề (không đẩy bảng).
 * - Khi ở đầu trang mà bấm đóng/mở: đóng mở mượt bằng hiệu ứng CSS transition.
 */
export default function AdminStickyFilter({
  title = 'Bộ lọc & Tìm kiếm',
  subtitle,
  icon,
  activeCount = 0,
  onReset,
  defaultOpen = true,
  className = '',
  children,
}: AdminStickyFilterProps) {
  const [isOpenAtTop, setIsOpenAtTop] = useState(defaultOpen);
  const [isCovered, setIsCovered] = useState(false);
  const [isOverlayOpen, setIsOverlayOpen] = useState(false);
  const [placeholderHeight, setPlaceholderHeight] = useState(0);

  const headerShellRef = useRef<HTMLDivElement | null>(null);
  const headerBarRef = useRef<HTMLDivElement | null>(null);
  const bodyWrapRef = useRef<HTMLDivElement | null>(null);
  const bodyContentRef = useRef<HTMLDivElement | null>(null);

  const isOpenAtTopRef = useRef(defaultOpen);
  const isCoveredRef = useRef(false);
  const isOverlayOpenRef = useRef(false);
  const lastMeasuredHeightRef = useRef(0);
  const rafIdRef = useRef<number | null>(null);

  useEffect(() => {
    isOpenAtTopRef.current = isOpenAtTop;
  }, [isOpenAtTop]);

  useEffect(() => {
    isOverlayOpenRef.current = isOverlayOpen;
  }, [isOverlayOpen]);

  // Theo dõi chiều cao thực tế của nội dung bộ lọc để giữ chỗ chính xác khi bật lớp nổi
  useEffect(() => {
    const contentEl = bodyContentRef.current;
    if (!contentEl || typeof ResizeObserver === 'undefined') return;

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const nextHeight = Math.round(entry.contentRect.height);
        if (nextHeight > 0 && !isOverlayOpenRef.current) {
          lastMeasuredHeightRef.current = nextHeight;
        }
      }
    });

    observer.observe(contentEl);
    return () => observer.disconnect();
  }, []);

  const syncScrollVisuals = useCallback(() => {
    const headerBar = headerBarRef.current;
    const bodyWrap = bodyWrapRef.current;
    if (!headerBar || !bodyWrap) return;

    if (!isOpenAtTopRef.current) {
      if (isCoveredRef.current) {
        isCoveredRef.current = false;
        setIsCovered(false);
      }
      if (isOverlayOpenRef.current) {
        isOverlayOpenRef.current = false;
        setIsOverlayOpen(false);
      }
      if (bodyContentRef.current) {
        bodyContentRef.current.style.clipPath = '';
        bodyContentRef.current.style.opacity = '';
      }
      return;
    }

    const headerBottom = headerBar.getBoundingClientRect().bottom;
    const bodyRect = bodyWrap.getBoundingClientRect();
    const effectiveHeight = bodyRect.height || lastMeasuredHeightRef.current;

    if (effectiveHeight <= 8) {
      if (isCoveredRef.current) {
        isCoveredRef.current = false;
        setIsCovered(false);
      }
      return;
    }

    const coveredPixels = Math.max(0, headerBottom - bodyRect.top);
    const progress = Math.min(1, coveredPixels / effectiveHeight);

    // Cuộn/cắt gọn đúng tại mép dưới thanh tiêu đề -> tạo cảm giác bộ lọc bị cuộn vào và che mất từ từ, không bao giờ lòi lên trên
    if (bodyContentRef.current && !isOverlayOpenRef.current) {
      if (coveredPixels <= 1) {
        bodyContentRef.current.style.clipPath = '';
        bodyContentRef.current.style.opacity = '1';
      } else if (progress >= 0.99) {
        bodyContentRef.current.style.clipPath = 'inset(100% -8px -8px -8px)';
        bodyContentRef.current.style.opacity = '0';
      } else {
        bodyContentRef.current.style.clipPath = `inset(${Math.ceil(coveredPixels)}px -8px -8px -8px)`;
        const fade = progress > 0.45 ? 1 - ((progress - 0.45) / 0.55) * 0.6 : 1;
        bodyContentRef.current.style.opacity = fade.toFixed(3);
      }
    }

    const nextCovered = bodyRect.bottom <= headerBottom + 2;
    if (nextCovered !== isCoveredRef.current) {
      isCoveredRef.current = nextCovered;
      setIsCovered(nextCovered);
      if (!nextCovered && isOverlayOpenRef.current) {
        isOverlayOpenRef.current = false;
        setIsOverlayOpen(false);
      }
    }
  }, []);

  useEffect(() => {
    const container = findAdminScrollContainer();
    const target: HTMLElement | Window = container ?? window;

    const onScroll = () => {
      if (rafIdRef.current !== null) return;
      rafIdRef.current = window.requestAnimationFrame(() => {
        rafIdRef.current = null;
        syncScrollVisuals();
      });
    };

    syncScrollVisuals();
    target.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });

    return () => {
      target.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (rafIdRef.current !== null) {
        window.cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };
  }, [syncScrollVisuals]);

  // Đóng lớp nổi khi nhấn Esc hoặc bấm ra ngoài vùng bộ lọc
  useEffect(() => {
    if (!isOverlayOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        isOverlayOpenRef.current = false;
        setIsOverlayOpen(false);
      }
    };

    const handleMouseDown = (event: MouseEvent) => {
      const shell = headerShellRef.current;
      if (shell && !shell.contains(event.target as Node)) {
        isOverlayOpenRef.current = false;
        setIsOverlayOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleMouseDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleMouseDown);
    };
  }, [isOverlayOpen]);

  const handleToggle = () => {
    if (isCoveredRef.current) {
      if (!isOverlayOpenRef.current) {
        const measured =
          bodyWrapRef.current?.getBoundingClientRect().height || lastMeasuredHeightRef.current;
        if (measured > 0) {
          lastMeasuredHeightRef.current = Math.round(measured);
          setPlaceholderHeight(Math.round(measured));
        }
        isOverlayOpenRef.current = true;
        setIsOverlayOpen(true);
      } else {
        isOverlayOpenRef.current = false;
        setIsOverlayOpen(false);
      }
      return;
    }

    setIsOpenAtTop((prev) => {
      const next = !prev;
      isOpenAtTopRef.current = next;
      if (next && bodyContentRef.current) {
        bodyContentRef.current.style.clipPath = '';
        bodyContentRef.current.style.opacity = '1';
      }
      return next;
    });
  };

  const isOverlayActive = isCovered && isOverlayOpen;
  const isVisuallyOpen = isOverlayActive || (isOpenAtTop && !isCovered);

  return (
    <>
      {/* 1. Thanh tiêu đề ghim cố định ở đầu trang (z-30) kèm vùng chắn đặc bg-slate-50 phía trên để không bao giờ lộ nội dung */}
      <div
        ref={headerShellRef}
        className={`sticky -top-3 z-30 -mx-1 -mt-3 bg-slate-50 px-1 pt-3 sm:-top-4 sm:-mt-4 sm:pt-4 lg:-top-5 lg:-mt-5 lg:pt-5 ${className}`}
      >
        <div
          ref={headerBarRef}
          className={`relative border border-slate-200 bg-white transition-[border-radius,box-shadow,border-color] duration-200 ${
            isVisuallyOpen
              ? isOverlayActive
                ? 'rounded-t-xl border-b-slate-100 shadow-lg'
                : 'rounded-t-xl border-b-slate-100 shadow-sm'
              : isCovered
                ? 'rounded-xl shadow-md'
                : 'rounded-xl shadow-sm'
          }`}
        >
          <header className="flex min-h-12 items-center justify-between gap-3 px-4">
            <button
              type="button"
              onClick={handleToggle}
              aria-expanded={isVisuallyOpen}
              className="flex min-w-0 flex-1 items-center gap-2 py-3 text-left"
            >
              {icon ?? <SlidersHorizontal className="h-4 w-4 shrink-0 text-blue-600" />}
              <span className="truncate text-sm font-bold text-slate-800">{title}</span>
              {subtitle && (
                <span className="hidden truncate text-xs font-semibold text-slate-400 sm:inline">
                  {subtitle}
                </span>
              )}
              {activeCount > 0 && (
                <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-blue-50 px-1.5 py-0.5 text-[11px] font-black leading-4 text-blue-700">
                  {activeCount}
                </span>
              )}
            </button>

            <div className="flex shrink-0 items-center gap-2">
              {activeCount > 0 && onReset && (
                <button
                  type="button"
                  onClick={onReset}
                  className="rounded-md px-2 py-1.5 text-xs font-bold text-slate-500 transition-colors hover:bg-red-50 hover:text-red-600"
                >
                  Đặt lại
                </button>
              )}
              <button
                type="button"
                onClick={handleToggle}
                aria-label={isVisuallyOpen ? 'Thu gọn bộ lọc' : 'Mở bộ lọc'}
                className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 transition-colors hover:bg-slate-50 hover:text-slate-700"
              >
                <ChevronDown
                  className={`h-4 w-4 transition-transform duration-200 ${
                    isVisuallyOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>
            </div>
          </header>

          {/* Lớp nổi mở mượt ngay dưới thanh tiêu đề khi đang cuộn phía dưới */}
          {isOverlayActive && (
            <div className="absolute -left-px -right-px top-full z-40 overflow-hidden rounded-b-xl border border-t-0 border-slate-200 bg-white shadow-xl">
              {children}
            </div>
          )}
        </div>
      </div>

      {/* 2. Nội dung bộ lọc nằm trong dòng chảy tự nhiên -> trượt mượt dưới thanh tiêu đề, không giật trang */}
      <div
        ref={bodyWrapRef}
        className={`!mt-0 relative z-10 grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
          isOpenAtTop
            ? 'grid-rows-[1fr] opacity-100'
            : 'pointer-events-none grid-rows-[0fr] opacity-0'
        } ${className}`}
      >
        <div className="overflow-hidden">
          {isOverlayActive ? (
            <div
              aria-hidden="true"
              style={{ height: placeholderHeight }}
              className="w-full"
            />
          ) : (
            <div
              ref={bodyContentRef}
              className={`-mt-px rounded-b-xl border-x border-b border-slate-200 bg-white shadow-sm will-change-[clip-path,opacity] ${
                isOpenAtTop ? '' : 'border-transparent shadow-none'
              }`}
            >
              {children}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
