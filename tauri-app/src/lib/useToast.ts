/**
 * useToast — 全局 Toast 通知 composable
 * 设计规范 §5.11
 */
import { ref, readonly } from "vue";

export type ToastVariant = "success" | "error" | "warning" | "info";

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant: ToastVariant;
  duration: number;
}

const toasts = ref<ToastItem[]>([]);
let toastIdCounter = 0;

function addToast(options: {
  title: string;
  description?: string;
  variant?: ToastVariant;
  duration?: number;
}) {
  const id = `toast-${++toastIdCounter}-${Date.now()}`;
  const toast: ToastItem = {
    id,
    title: options.title,
    description: options.description,
    variant: options.variant ?? "info",
    duration: options.duration ?? 4000,
  };

  toasts.value.push(toast);

  if (toast.duration > 0) {
    setTimeout(() => {
      removeToast(id);
    }, toast.duration);
  }

  return id;
}

function removeToast(id: string) {
  const index = toasts.value.findIndex((t) => t.id === id);
  if (index !== -1) {
    toasts.value.splice(index, 1);
  }
}

export function useToast() {
  return {
    toasts: readonly(toasts),
    addToast,
    removeToast,
    success(title: string, description?: string) {
      return addToast({ title, description, variant: "success" });
    },
    error(title: string, description?: string) {
      return addToast({ title, description, variant: "error" });
    },
    warning(title: string, description?: string) {
      return addToast({ title, description, variant: "warning" });
    },
    info(title: string, description?: string) {
      return addToast({ title, description, variant: "info" });
    },
  };
}
