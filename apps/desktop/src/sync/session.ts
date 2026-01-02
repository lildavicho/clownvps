import { ENV_BRANCH_ID, ENV_SESSION_TOKEN, ENV_TENANT_ID } from "./config";

export type SessionContext = {
  token: string | null;
  tenantId: string | null;
  branchId: string | null;
};

type StoredUserData = {
  tenant_id?: string;
  branch_id?: string | null;
};

function readStorageItem(key: string): string | null {
  try {
    const local = window.localStorage.getItem(key);
    if (local) return local;
    const session = window.sessionStorage.getItem(key);
    return session;
  } catch {
    return null;
  }
}

function parseUserData(raw: string | null): StoredUserData | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return null;
    const obj = parsed as Record<string, unknown>;
    const tenant_id = typeof obj.tenant_id === "string" ? obj.tenant_id : undefined;
    const branch_id = typeof obj.branch_id === "string" ? obj.branch_id : obj.branch_id === null ? null : undefined;
    return { tenant_id, branch_id };
  } catch {
    return null;
  }
}

export const getSessionContext = (): SessionContext => {
  const token = readStorageItem("auth_token");
  const user = parseUserData(readStorageItem("user_data"));
  return {
    token: token ?? ENV_SESSION_TOKEN,
    tenantId: user?.tenant_id ?? ENV_TENANT_ID,
    branchId: user?.branch_id ?? ENV_BRANCH_ID,
  };
};
