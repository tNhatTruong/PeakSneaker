import { createContext, useContext } from "react";

export type DialogTone = "default" | "danger";

export interface ConfirmDialogOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: DialogTone;
}

export interface PromptDialogOptions {
  title: string;
  message?: string;
  placeholder?: string;
  initialValue?: string;
  required?: boolean;
  requiredMessage?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: DialogTone;
}

export interface ConfirmDialogContextValue {
  confirm: (options: ConfirmDialogOptions) => Promise<boolean>;
  prompt: (options: PromptDialogOptions) => Promise<string | null>;
}

export const ConfirmDialogContext = createContext<ConfirmDialogContextValue | undefined>(undefined);

export function useConfirm(): ConfirmDialogContextValue {
  const context = useContext(ConfirmDialogContext);
  if (!context) {
    throw new Error("useConfirm phải được sử dụng bên trong ConfirmDialogProvider");
  }
  return context;
}
