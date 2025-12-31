import * as React from "react";
import * as ToastPrimitive from "@radix-ui/react-toast";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

type ToastVariant = "default" | "warning";

type ToastData = {
  id: string;
  title?: string;
  description?: string;
  variant?: ToastVariant;
};

type ToastContextValue = {
  toast: (toast: Omit<ToastData, "id">) => void;
};

const ToastContext = React.createContext<ToastContextValue | undefined>(undefined);

const createId = () => Math.random().toString(36).slice(2, 9);

export const ToastProvider = ({ children }: { children: React.ReactNode }) => {
  const [toasts, setToasts] = React.useState<ToastData[]>([]);
  const reduceMotion = useReducedMotion();

  const addToast = React.useCallback((toast: Omit<ToastData, "id">) => {
    setToasts((prev) => [...prev, { ...toast, id: createId() }]);
  }, []);

  const dismissToast = React.useCallback((id: string) => {
    setToasts((prev) => prev.filter((toast) => toast.id !== id));
  }, []);

  return (
    <ToastPrimitive.Provider swipeDirection="right">
      <ToastContext.Provider value={{ toast: addToast }}>
        {children}
        <AnimatePresence>
          {toasts.map((toast) => (
            <ToastPrimitive.Root
              asChild
              key={toast.id}
              defaultOpen
              duration={4000}
              onOpenChange={(open) => {
                if (!open) dismissToast(toast.id);
              }}
            >
              <motion.div
                className={cn(
                  "rounded-2xl border border-border/80 bg-panel px-4 py-3 shadow-xl",
                  toast.variant === "warning" && "border-accent2/40"
                )}
                initial={reduceMotion ? { opacity: 0 } : { opacity: 0, x: 40, scale: 0.96 }}
                animate={reduceMotion ? { opacity: 1 } : { opacity: 1, x: 0, scale: 1 }}
                exit={reduceMotion ? { opacity: 0 } : { opacity: 0, x: 40, scale: 0.96 }}
                transition={{ duration: reduceMotion ? 0 : 0.2 }}
              >
                <div className="flex flex-col gap-1">
                  {toast.title && (
                    <ToastPrimitive.Title className="text-sm font-semibold text-text">
                      {toast.title}
                    </ToastPrimitive.Title>
                  )}
                  {toast.description && (
                    <ToastPrimitive.Description className="text-xs text-muted">
                      {toast.description}
                    </ToastPrimitive.Description>
                  )}
                </div>
              </motion.div>
            </ToastPrimitive.Root>
          ))}
        </AnimatePresence>
        <ToastPrimitive.Viewport className="fixed right-6 top-6 z-50 flex w-80 flex-col gap-3 outline-none" />
      </ToastContext.Provider>
    </ToastPrimitive.Provider>
  );
};

export const useToast = () => {
  const context = React.useContext(ToastContext);
  if (!context) {
    throw new Error("useToast must be used within ToastProvider");
  }
  return context;
};
