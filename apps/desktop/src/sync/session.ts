import { useAuthStore } from "@/store/authStore";
import { ENV_BRANCH_ID, ENV_SESSION_TOKEN, ENV_TENANT_ID } from "./config";

export type SessionContext = {
  token: string | null;
  tenantId: string | null;
  branchId: string | null;
};

export const getSessionContext = (): SessionContext => {
  const state = useAuthStore.getState();
  return {
    token: state.sessionToken ?? ENV_SESSION_TOKEN,
    tenantId: state.tenantId ?? ENV_TENANT_ID,
    branchId: state.branchId ?? ENV_BRANCH_ID,
  };
};
