import { app, BrowserWindow, dialog, ipcMain } from "electron";
import { promises as fs } from "fs";
import path from "path";
import { fileURLToPath } from "url";
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
let mainWindow = null;
const devServerUrl = process.env.VITE_DEV_SERVER_URL ?? (app.isPackaged ? null : "http://localhost:5173");
let currentTenantId = null;
const sanitizeTenantId = (tenantId) => {
    return tenantId.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 64);
};
const getDbFileName = () => {
    if (!currentTenantId)
        return "clownvps_default.db";
    return `clownvps_${sanitizeTenantId(currentTenantId)}.db`;
};
const getDbPath = () => {
    const dataDir = path.join(app.getPath("userData"), "data");
    return path.join(dataDir, getDbFileName());
};
const ensureDbDir = async () => {
    const dbPath = getDbPath();
    await fs.mkdir(path.dirname(dbPath), { recursive: true });
};
const createWindow = () => {
    mainWindow = new BrowserWindow({
        width: 1360,
        height: 840,
        backgroundColor: "#0c0d10",
        show: false,
        webPreferences: {
            contextIsolation: true,
            preload: path.join(__dirname, "preload.js"),
        },
    });
    mainWindow.once("ready-to-show", () => {
        mainWindow?.show();
    });
    if (devServerUrl) {
        void mainWindow.loadURL(devServerUrl);
    }
    else {
        void mainWindow.loadFile(path.join(__dirname, "../renderer/index.html"));
    }
};
app.whenReady().then(() => {
    createWindow();
    app.on("activate", () => {
        if (BrowserWindow.getAllWindows().length === 0)
            createWindow();
    });
});
app.on("window-all-closed", () => {
    if (process.platform !== "darwin")
        app.quit();
});
ipcMain.handle("app:ping", () => "pong");
ipcMain.handle("db:getPath", () => getDbPath());
ipcMain.handle("db:setTenant", async (_event, tenantId) => {
    currentTenantId = typeof tenantId === "string" && tenantId.trim().length > 0 ? tenantId.trim() : null;
    await ensureDbDir();
    return getDbPath();
});
ipcMain.handle("db:load", async () => {
    const dbPath = getDbPath();
    try {
        const bytes = await fs.readFile(dbPath);
        return bytes;
    }
    catch (error) {
        if (error.code === "ENOENT") {
            return null;
        }
        throw error;
    }
});
ipcMain.handle("db:save", async (_event, bytes) => {
    await ensureDbDir();
    const dbPath = getDbPath();
    const tempPath = `${dbPath}.tmp`;
    const buffer = Buffer.from(bytes);
    await fs.writeFile(tempPath, buffer);
    await fs.rename(tempPath, dbPath);
    return true;
});
ipcMain.handle("db:getInfo", async () => {
    const dbPath = getDbPath();
    await ensureDbDir();
    try {
        const stat = await fs.stat(dbPath);
        return { path: dbPath, size: stat.size };
    }
    catch (error) {
        if (error.code === "ENOENT") {
            return { path: dbPath, size: 0 };
        }
        throw error;
    }
});
ipcMain.handle("db:exportFile", async (_event, bytes) => {
    const defaultName = `${path.parse(getDbFileName()).name}_backup.db`;
    const { canceled, filePath } = await dialog.showSaveDialog({
        title: "Exportar base de datos",
        defaultPath: path.join(app.getPath("downloads"), defaultName),
        filters: [{ name: "SQLite DB", extensions: ["db", "sqlite", "sqlite3"] }],
    });
    if (canceled || !filePath)
        return null;
    await fs.writeFile(filePath, Buffer.from(bytes));
    return filePath;
});
ipcMain.handle("db:importFile", async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog({
        title: "Importar base de datos",
        properties: ["openFile"],
        filters: [{ name: "SQLite DB", extensions: ["db", "sqlite", "sqlite3"] }],
    });
    if (canceled || filePaths.length === 0)
        return null;
    const bytes = await fs.readFile(filePaths[0]);
    return bytes;
});
