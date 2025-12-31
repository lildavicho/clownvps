import { useEffect, useCallback } from "react";

type Shortcut = {
    key: string;
    ctrl?: boolean;
    shift?: boolean;
    alt?: boolean;
    handler: () => void;
    preventDefault?: boolean;
};

export const useKeyboardShortcuts = (shortcuts: Shortcut[], enabled = true) => {
    const handleKeyDown = useCallback(
        (event: KeyboardEvent) => {
            if (!enabled) return;

            const target = event.target as HTMLElement;
            const isInput = target.tagName === "INPUT" || target.tagName === "TEXTAREA";

            for (const shortcut of shortcuts) {
                const keyMatch = event.key.toLowerCase() === shortcut.key.toLowerCase() ||
                    event.code.toLowerCase() === shortcut.key.toLowerCase();

                if (!keyMatch) continue;

                const ctrlMatch = shortcut.ctrl ? event.ctrlKey || event.metaKey : !event.ctrlKey && !event.metaKey;
                const shiftMatch = shortcut.shift ? event.shiftKey : !event.shiftKey;
                const altMatch = shortcut.alt ? event.altKey : !event.altKey;

                if (ctrlMatch && shiftMatch && altMatch) {
                    if (isInput && !shortcut.ctrl && shortcut.key.length === 1) continue;

                    if (shortcut.preventDefault !== false) {
                        event.preventDefault();
                    }
                    shortcut.handler();
                    return;
                }
            }
        },
        [shortcuts, enabled]
    );

    useEffect(() => {
        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [handleKeyDown]);
};
