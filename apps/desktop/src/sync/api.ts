import { API_URL } from "./config";
import { getSessionContext } from "./session";

export const apiFetch = async <T>(path: string, options: RequestInit = {}) => {
  const session = getSessionContext();
  if (!session.token || !session.tenantId) {
    throw new Error("Missing session context");
  }

  const headers = new Headers(options.headers);
  headers.set("authorization", `Bearer ${session.token}`);
  headers.set("x-tenant-id", session.tenantId);
  if (session.branchId) {
    headers.set("x-branch-id", session.branchId);
  }
  if (!headers.has("content-type") && options.body) {
    headers.set("content-type", "application/json");
  }

  const response = await fetch(`${API_URL}${path}`, { ...options, headers });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Sync error ${response.status}: ${text}`);
  }
  return (await response.json()) as T;
};
