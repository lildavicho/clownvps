import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("electronAPI", {
  ping: () => ipcRenderer.invoke("app:ping"),
  loadDbBytes: () => ipcRenderer.invoke("db:load"),
  saveDbBytes: (bytes: Uint8Array) => ipcRenderer.invoke("db:save", bytes),
  getDbPath: () => ipcRenderer.invoke("db:getPath"),
  setTenantId: (tenantId: string | null) => ipcRenderer.invoke("db:setTenant", tenantId),
});
