import { useEffect, useRef } from "react";

type ScannerOptions = {
  minLength?: number;
  timeoutMs?: number;
};

export const useScannerBuffer = (onScan: (code: string) => void, options?: ScannerOptions) => {
  const bufferRef = useRef("");
  const timeoutRef = useRef<number | null>(null);
  const minLength = options?.minLength ?? 3;
  const timeoutMs = options?.timeoutMs ?? 120;

  useEffect(() => {
    const resetBuffer = () => {
      bufferRef.current = "";
      if (timeoutRef.current) {
        window.clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
    };

    const flushBuffer = () => {
      const value = bufferRef.current.trim();
      if (value.length >= minLength) {
        onScan(value);
      }
      resetBuffer();
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === "Shift" || event.key === "Tab") return;

      if (event.key === "Enter") {
        flushBuffer();
        return;
      }

      if (event.key.length === 1) {
        bufferRef.current += event.key;
        if (timeoutRef.current) {
          window.clearTimeout(timeoutRef.current);
        }
        timeoutRef.current = window.setTimeout(() => {
          resetBuffer();
        }, timeoutMs);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      resetBuffer();
    };
  }, [minLength, onScan, timeoutMs]);
};
