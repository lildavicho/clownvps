import { WS_URL } from "./config";
import { getSessionContext } from "./session";
import type { SyncEventPayload } from "./types";

type WsClientOptions = {
  onEvent: (payload: SyncEventPayload) => void;
  onStatus?: (status: "connecting" | "open" | "closed") => void;
};

export const createWsClient = ({ onEvent, onStatus }: WsClientOptions) => {
  let socket: WebSocket | null = null;
  let closed = false;
  let retry = 0;
  let reconnectTimer: number | null = null;

  const connect = () => {
    const session = getSessionContext();
    if (!session.token || !session.tenantId) {
      scheduleReconnect();
      return;
    }
    onStatus?.("connecting");
    const url = new URL(WS_URL);
    url.searchParams.set("token", session.token);
    url.searchParams.set("tenant_id", session.tenantId);
    if (session.branchId) {
      url.searchParams.set("branch_id", session.branchId);
    }

    socket = new WebSocket(url.toString());
    socket.onopen = () => {
      retry = 0;
      onStatus?.("open");
    };

    socket.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data as string) as SyncEventPayload;
        onEvent(payload);
      } catch (error) {
        console.error("Invalid WS event payload", error);
      }
    };

    socket.onclose = () => {
      onStatus?.("closed");
      if (closed) return;
      scheduleReconnect();
    };
  };

  const scheduleReconnect = () => {
    if (closed) return;
    retry += 1;
    const delay = Math.min(30000, 1000 * 2 ** Math.min(retry, 5));
    if (reconnectTimer) window.clearTimeout(reconnectTimer);
    reconnectTimer = window.setTimeout(() => {
      connect();
    }, delay);
  };

  const start = () => {
    closed = false;
    connect();
  };

  const stop = () => {
    closed = true;
    if (reconnectTimer) {
      window.clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    socket?.close();
    socket = null;
  };

  return { start, stop };
};
