import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, HelpCircle, X } from "lucide-react";
import {
  ConfirmDialogContext,
  type ConfirmDialogOptions,
  type PromptDialogOptions,
} from "../hooks/useConfirm";

type ActiveDialogState =
  | {
      kind: "confirm";
      options: ConfirmDialogOptions;
      resolve: (value: boolean) => void;
    }
  | {
      kind: "prompt";
      options: PromptDialogOptions;
      resolve: (value: string | null) => void;
    };

export function ConfirmDialogProvider({ children }: { children: ReactNode }) {
  const [dialog, setDialog] = useState<ActiveDialogState | null>(null);
  const [inputValue, setInputValue] = useState("");
  const [inputError, setInputError] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const confirm = useCallback((options: ConfirmDialogOptions): Promise<boolean> => {
    return new Promise<boolean>((resolve) => {
      setInputValue("");
      setInputError("");
      setDialog({ kind: "confirm", options, resolve });
    });
  }, []);

  const prompt = useCallback((options: PromptDialogOptions): Promise<string | null> => {
    return new Promise<string | null>((resolve) => {
      setInputValue(options.initialValue ?? "");
      setInputError("");
      setDialog({ kind: "prompt", options, resolve });
    });
  }, []);

  const handleClose = useCallback(() => {
    if (!dialog) return;
    const active = dialog;
    setDialog(null);
    setInputError("");
    if (active.kind === "confirm") {
      active.resolve(false);
    } else {
      active.resolve(null);
    }
  }, [dialog]);

  const handleSubmit = (event?: FormEvent) => {
    event?.preventDefault();
    if (!dialog) return;
    if (dialog.kind === "confirm") {
      const resolve = dialog.resolve;
      setDialog(null);
      resolve(true);
      return;
    }

    const trimmed = inputValue.trim();
    if (dialog.options.required && !trimmed) {
      setInputError(dialog.options.requiredMessage || "Vui lòng nhập đầy đủ thông tin trước khi xác nhận.");
      textareaRef.current?.focus();
      return;
    }

    const resolve = dialog.resolve;
    setDialog(null);
    setInputError("");
    resolve(trimmed);
  };

  useEffect(() => {
    if (!dialog) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        handleClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    if (dialog.kind === "prompt") {
      window.setTimeout(() => textareaRef.current?.focus(), 0);
    }

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [dialog, handleClose]);

  const tone = dialog?.options.tone ?? "default";
  const isDanger = tone === "danger";

  return (
    <ConfirmDialogContext.Provider value={{ confirm, prompt }}>
      {children}
      {dialog &&
        createPortal(
          <div
            className="fixed inset-0 z-[120] flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-labelledby="peaksneaker-dialog-title"
            onClick={(event) => {
              if (event.target === event.currentTarget) handleClose();
            }}
          >
            <form
              onSubmit={handleSubmit}
              className="w-full max-w-md border border-zinc-200 bg-white text-zinc-950 shadow-2xl"
            >
              <div className={`h-1 w-full ${isDanger ? "bg-red-600" : "bg-zinc-950"}`} />
              <div className="p-6">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3.5">
                    <div
                      className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center border ${
                        isDanger
                          ? "border-red-200 bg-red-50 text-red-600"
                          : "border-zinc-200 bg-zinc-100 text-zinc-900"
                      }`}
                    >
                      {isDanger ? (
                        <AlertTriangle className="h-5 w-5" />
                      ) : (
                        <HelpCircle className="h-5 w-5" />
                      )}
                    </div>
                    <div>
                      <h2
                        id="peaksneaker-dialog-title"
                        className="text-base font-black tracking-tight text-zinc-950"
                      >
                        {dialog.options.title}
                      </h2>
                      {dialog.options.message && (
                        <p className="mt-1.5 text-sm leading-6 text-zinc-600">
                          {dialog.options.message}
                        </p>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleClose}
                    aria-label="Đóng hộp thoại"
                    className="p-1 text-zinc-400 transition-colors hover:text-zinc-950"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {dialog.kind === "prompt" && (
                  <div className="mt-5">
                    <textarea
                      ref={textareaRef}
                      rows={3}
                      value={inputValue}
                      onChange={(event) => {
                        setInputValue(event.target.value);
                        if (inputError) setInputError("");
                      }}
                      placeholder={dialog.options.placeholder || "Nhập nội dung..."}
                      className="w-full border border-zinc-300 bg-zinc-50 px-3.5 py-2.5 text-sm text-zinc-950 outline-none transition-colors focus:border-zinc-950 focus:bg-white"
                    />
                    {inputError && (
                      <p className="mt-1.5 text-xs font-semibold text-red-600">{inputError}</p>
                    )}
                  </div>
                )}

                <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    onClick={handleClose}
                    className="inline-flex h-10 items-center justify-center border border-zinc-300 bg-white px-5 text-xs font-bold uppercase tracking-[0.12em] text-zinc-700 transition-colors hover:border-zinc-950 hover:text-zinc-950"
                  >
                    {dialog.options.cancelLabel || "Hủy"}
                  </button>
                  <button
                    type="submit"
                    className={`inline-flex h-10 items-center justify-center px-5 text-xs font-black uppercase tracking-[0.12em] text-white transition-colors ${
                      isDanger
                        ? "bg-red-600 hover:bg-red-700"
                        : "bg-zinc-950 hover:bg-zinc-800"
                    }`}
                  >
                    {dialog.options.confirmLabel || "Xác nhận"}
                  </button>
                </div>
              </div>
            </form>
          </div>,
          document.body
        )}
    </ConfirmDialogContext.Provider>
  );
}
