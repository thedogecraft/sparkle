process.env.UV_THREADPOOL_SIZE = "32"

import { app, shell, BrowserWindow, ipcMain, Tray } from "electron"
import { mkdir, writeFile } from "fs/promises"
import { join } from "path"
import log from "electron-log"
import { createTray } from "@main/tray"
import { setupPowerShellHandlers } from "@main/powershell"
import { setupSystemHandlers } from "@main/system"
import { setupTweaksHandlers } from "@main/tweakHandler"
import { setupDNSHandlers } from "@main/dnsHandler"
import { setupBackupHandlers } from "@main/backup"
import { setupDebloatHandlers } from "@main/debloat"
import { setupCleanerHandlers } from "@main/cleaner"
import { initAutoUpdater } from "@main/updates"
import { setMainWindow } from "@main/windowState"
import Store from "electron-store"
import { is, getResourcePath } from "@main/utils"
import { startDiscordRPC } from "@main/rpc"
import { getSetting, setSetting } from "@main/settings"

console.log = log.log
console.error = log.error
console.warn = log.warn

log.initialize()

const legacyStore = new Store()
for (const key of ["showTray", "rpcEnabled"] as const) {
  if (getSetting(key) === undefined) {
    const legacyValue = legacyStore.get(key)
    if (legacyValue !== undefined) setSetting(key, String(legacyValue))
  }
}

let trayInstance: Tray | null = null
if (getSetting("showTray") === undefined) {
  setSetting("showTray", "false")
}

ipcMain.handle("tray:get", () => {
  return getSetting("showTray") === "true"
})
ipcMain.handle("tray:set", (_event: Electron.IpcMainInvokeEvent, value: boolean) => {
  setSetting("showTray", value.toString())
  if (mainWindow) {
    if (value) {
      if (!trayInstance) {
        trayInstance = createTray(mainWindow)
      }
    } else {
      if (trayInstance) {
        trayInstance.destroy()
        trayInstance = null
      }
    }
  }
  return getSetting("showTray") === "true"
})

const gotTheLock = app.requestSingleInstanceLock()

if (!gotTheLock) {
  app.quit()
} else {
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.focus()
    }
  })
}

let mainWindow: BrowserWindow | null = null

function createWindow(): void {
  console.log("[Sparkle]: createWindow called")
  console.log("[Sparkle]: __dirname =", __dirname)
  console.log("[Sparkle]: icon path =", getResourcePath("sparkle2.ico"))
  console.log("[Sparkle]: preload path =", join(__dirname, "../preload/index.js"))
  console.log("[Sparkle]: renderer path =", join(__dirname, "../renderer/index.html"))

  try {
    mainWindow = new BrowserWindow({
      width: 1380,
      backgroundColor: "#0c121f",
      height: 760,
      // minWidth: 1380,
      // minHeight: 760,
      minWidth: 790,
      center: true,
      frame: false,
      show: false,
      autoHideMenuBar: true,
      icon: getResourcePath("sparkle2.ico"),
      webPreferences: {
        preload: join(__dirname, "../preload/index.js"),
        devTools: app.isPackaged ? false : true,
        sandbox: false,
        spellcheck: false,
      },
    })
    console.log("[Sparkle]: BrowserWindow created")
    setMainWindow(mainWindow)
  } catch (err: any) {
    console.error("[Sparkle]: BrowserWindow creation failed:", err)
    throw err
  }

  mainWindow.webContents.setWindowOpenHandler((details: Electron.HandlerDetails) => {
    shell.openExternal(details.url)
    return { action: "deny" }
  })

  if (is.dev && process.env["ELECTRON_RENDERER_URL"]) {
    console.log("[Sparkle]: Loading renderer from URL:", process.env["ELECTRON_RENDERER_URL"])
    mainWindow.loadURL(process.env["ELECTRON_RENDERER_URL"])
  } else {
    console.log("[Sparkle]: Loading renderer from file")
    mainWindow.loadFile(join(__dirname, "../renderer/index.html"))
  }

  mainWindow.once("ready-to-show", () => {
    console.log("[Sparkle]: Window ready to show")
    mainWindow!.show()
  })

  mainWindow.webContents.on(
    "did-fail-load",
    (_event: Electron.Event, errorCode: number, errorDescription: string) => {
      console.error("[Sparkle]: Renderer failed to load:", errorCode, errorDescription)
    },
  )
}
app.commandLine.appendSwitch("no-sandbox")
app
  .whenReady()
  .then(() => {
    console.log("[Sparkle]: App ready, creating window...")
    try {
      createWindow()
      console.log("[Sparkle]: Window created successfully")
    } catch (err: any) {
      console.error("[Sparkle]: createWindow failed:", err)
    }
    initAutoUpdater(() => mainWindow)
    console.log("[Sparkle]: Auto updater initialized")
    if (getSetting("showTray") === "true") {
      console.log("[Sparkle]: Creating tray...")
      try {
        trayInstance = createTray(mainWindow!)
        console.log("[Sparkle]: Tray created")
      } catch (err: any) {
        console.error("[Sparkle]: Tray creation failed:", err)
      }
    }
    setupPowerShellHandlers()
    setupSystemHandlers()
    setupTweaksHandlers()
    setupDNSHandlers()
    setupBackupHandlers()
    setupDebloatHandlers()
    setupCleanerHandlers()
    if (getSetting("rpcEnabled") !== "false") {
      startDiscordRPC()
    }
    console.log("[Sparkle]: Handlers setup complete")

    ipcMain.on("window-minimize", () => {
      if (mainWindow) mainWindow.minimize()
    })

    ipcMain.on("window-toggle-maximize", () => {
      if (mainWindow) {
        if (mainWindow.isMaximized()) {
          mainWindow.unmaximize()
        } else {
          mainWindow.maximize()
        }
      }
    })

    ipcMain.on("window-close", () => {
      if (mainWindow) {
        if (getSetting("showTray") === "true") {
          mainWindow.hide()
        } else {
          app.quit()
        }
      }
    })

    ipcMain.handle("open-devtools", () => {
      if (mainWindow) {
        mainWindow.webContents.openDevTools()
      }
    })

    ipcMain.handle(
      "screenshot:capture",
      async (
        event: Electron.IpcMainInvokeEvent,
        payload: { page?: string; theme?: string } = {},
      ): Promise<{ filePath: string; directory: string }> => {
        const targetWindow = BrowserWindow.fromWebContents(event.sender) ?? mainWindow
        if (!targetWindow) throw new Error("No Sparkle window is available for screenshots")

        const image = await targetWindow.webContents.capturePage()
        const directory = join(app.getPath("pictures"), "Sparkle Screenshots")
        await mkdir(directory, { recursive: true })

        const page =
          (payload.page ?? "page")
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-|-$/g, "") || "page"
        const theme =
          payload.theme === "light" || payload.theme === "dark" ? payload.theme : "theme"
        const timestamp = new Date().toISOString().replace(/[:.]/g, "-")
        const filePath = join(directory, `sparkle-${page}-${theme}-${timestamp}.png`)

        await writeFile(filePath, image.toPNG())
        return { filePath, directory }
      },
    )

    app.on("activate", function () {
      if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })
  })
  .catch((err: any) => {
    console.error("[Sparkle]: app.whenReady failed:", err)
  })
