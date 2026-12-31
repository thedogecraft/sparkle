/// <reference types="vite/client" />

interface Window {
  electron: {
    minimize: () => void
    toggleMaximize: () => void
    close: () => void
    invoke: (channel: string, data?: any) => Promise<any>
    ipcRenderer: import("electron").IpcRenderer
  }
  api: {
    initialSettings: Record<string, string>
    setSetting: (key: string, value: string) => Promise<boolean>
    removeSetting: (key: string) => Promise<boolean>
    clearSettings: () => Promise<boolean>
  }
}
