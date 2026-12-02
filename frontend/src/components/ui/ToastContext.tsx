import React, { createContext, useCallback, useContext, useState } from "react";
import { CheckCircle2, AlertCircle, AlertTriangle, Info, X } from "lucide-react";

type ToastType = "success" | "error" | "warning" | "info";

interface ToastItem {
  id: string;
  type: ToastType;
  title: string;
  message?: string;
}

interface ToastContextValue {
  toast: (opts: { type?: ToastType; title: string; message?: string; durationMs?: number }) => void;
  success: (title: string, message?: string) => void;
  error: (title: string, message?: string) => void;
  info: (title: string, message?: string) => void;
  warning: (title: string, message?: string) => void;
}

const ToastContext = createContext<ToastContextValue | undefined>(undefined);

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [items, setItems] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const toast = useCallback(
    ({
      type = "info",
      title,
      message,
      durationMs = 4500,
    }: {
      type?: ToastType;
      title: string;
      message?: string;
      durationMs?: number;
    }) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setItems((prev) => [...prev.slice(-4), { id, type, title, message }]);
      if (durationMs > 0) {
        setTimeout(() => dismiss(id), durationMs);
      }
    },
    [dismiss]
  );

  const value: ToastContextValue = {
    toast,
    success: (title, message) => toast({ type: "success", title, message }),
    error: (title, message) => toast({ type: "error", title, message, durationMs: 6500 }),
    warning: (title, message) => toast({ type: "warning", title, message, durationMs: 5500 }),
    info: (title, message) => toast({ type: "info", title, message }),
  };

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-4 right-4 z-[100] flex flex-col gap-2.5 max-w-sm w-full pointer-events-none px-4 sm:px-0"
      >
        {items.map((item) => {
          const styles = {
            success: "border-emerald-500/30 bg-surface text-text-primary",
            error: "border-red-500/35 bg-surface text-text-primary",
            warning: "border-amber-500/35 bg-surface text-text-primary",
            info: "border-indigo-500/35 bg-surface text-text-primary",
          }[item.type];

          const Icon = {
            success: CheckCircle2,
            error: AlertCircle,
            warning: AlertTriangle,
            info: Info,
          }[item.type];

          const iconColor = {
            success: "text-emerald-400",
            error: "text-red-400",
            warning: "text-amber-400",
            info: "text-indigo-400",
          }[item.type];

          return (
            <div
              key={item.id}
              role="status"
              className={`pointer-events-auto rounded-xl border p-3.5 shadow-elevated backdrop-blur-md flex items-start gap-3 transition-all ${styles}`}
            >
              <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${iconColor}`} />
              <div className="flex-1 min-w-0">
                <div className="text-xs font-semibold text-text-primary">{item.title}</div>
                {item.message && (
                  <div className="text-[11px] text-text-secondary mt-0.5 leading-relaxed break-words">
                    {item.message}
                  </div>
                )}
              </div>
              <button
                onClick={() => dismiss(item.id)}
                className="p-1 rounded-md text-text-muted hover:text-text-primary hover:bg-surface-elevated"
                aria-label="Dismiss notification"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
};

export const useToast = (): ToastContextValue => {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return ctx;
};
