import { app, BrowserWindow, ipcMain } from "electron";
import { promises as fs } from "fs";
import path from "path";
import { fileURLToPath } from "url";
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
let mainWindow = null;
const devServerUrl = process.env.VITE_DEV_SERVER_URL ?? (app.isPackaged ? null : "http://localhost:5173");
const dbFileName = "local.db";
const getDbPath = () => {
    const dataDir = path.join(app.getPath("appData"), app.getName(), "data");
    return path.join(dataDir, dbFileName);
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
