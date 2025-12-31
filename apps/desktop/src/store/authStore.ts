import { create } from "zustand";
import { persist } from "zustand/middleware";

type User = {
    id: string;
    email: string;
    name: string;
    role: "admin" | "cashier" | "manager";
};

type AuthState = {
    user: User | null;
    isAuthenticated: boolean;
    isLoading: boolean;
    error: string | null;
    sessionToken: string | null;
    tenantId: string | null;
    branchId: string | null;
    login: (email: string, password: string) => Promise<boolean>;
    logout: () => void;
    clearError: () => void;
    setSession: (data: { token?: string | null; tenantId?: string | null; branchId?: string | null }) => void;
};

export const useAuthStore = create<AuthState>()(
    persist(
        (set) => ({
            user: null,
            isAuthenticated: false,
            isLoading: false,
            error: null,
            sessionToken: null,
            tenantId: null,
            branchId: null,

            login: async (email: string, password: string) => {
                set({ isLoading: true, error: null });

                await new Promise((resolve) => setTimeout(resolve, 800));

                if (password.length < 4) {
                    set({ isLoading: false, error: "Invalid credentials" });
                    return false;
                }

                const user: User = {
                    id: crypto.randomUUID(),
                    email,
                    name: email.split("@")[0] ?? "User",
                    role: email.includes("admin") ? "admin" : "cashier",
                };

                set({ user, isAuthenticated: true, isLoading: false, error: null });
                return true;
            },

            logout: () => {
                set({ user: null, isAuthenticated: false, error: null, sessionToken: null });
            },

            clearError: () => {
                set({ error: null });
            },

            setSession: (data) => {
                set((state) => ({
                    sessionToken: data.token ?? state.sessionToken,
                    tenantId: data.tenantId ?? state.tenantId,
                    branchId: data.branchId ?? state.branchId,
                }));
            },
        }),
        {
            name: "clownvaps-auth",
            partialize: (state) => ({
                user: state.user,
                isAuthenticated: state.isAuthenticated,
                sessionToken: state.sessionToken,
                tenantId: state.tenantId,
                branchId: state.branchId,
            }),
        }
    )
);
