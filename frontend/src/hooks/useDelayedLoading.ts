import { useEffect, useState } from "react";

/**
 * Trì hoãn hiển thị trạng thái tải để tránh nhấp nháy spinner khi phản hồi mạng nhanh.
 */
export function useDelayedLoading(loading: boolean, delayMs = 180): boolean {
  const [readyToShow, setReadyToShow] = useState(false);

  useEffect(() => {
    if (!loading) {
      return;
    }

    const timer = window.setTimeout(() => {
      setReadyToShow(true);
    }, delayMs);

    return () => {
      window.clearTimeout(timer);
      setReadyToShow(false);
    };
  }, [loading, delayMs]);

  return loading && readyToShow;
}
