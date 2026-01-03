import { contextBridge, ipcRenderer } from "electron";
contextBridge.exposeInMainWorld("electronAPI", {
    ping: () => ipcRenderer.invoke("app:ping"),
    loadDbBytes: () => ipcRenderer.invoke("db:load"),
    saveDbBytes: (bytes) => ipcRenderer.invoke("db:save", bytes),
    getDbPath: () => ipcRenderer.invoke("db:getPath"),
    getDbInfo: () => ipcRenderer.invoke("db:getInfo"),
    exportDbBytes: (bytes) => ipcRenderer.invoke("db:exportFile", bytes),
    importDbBytes: () => ipcRenderer.invoke("db:importFile"),
    setTenantId: (tenantId) => ipcRenderer.invoke("db:setTenant", tenantId),
});
