import { useState } from "react"
import { Download, Menu, Minus, Shield, ShieldOff, Square, X } from "lucide-react"
import { close, minimize, toggleMaximize } from "../lib/electron"
import sparkleLogo from "../../../../resources/sparklelogo.png"
import useAppInstallStore from "@/store/appInstallStore"
import InstallConsoleModal from "./installConsoleModal"
import Tooltip from "./ui/tooltip"

interface TitleBarProps {
  onToggleSidebar: () => void
  sidebarCollapsed: boolean
  adminStatus: boolean | null
}

function TitleBar({
  onToggleSidebar,
  sidebarCollapsed: _sidebarCollapsed,
  adminStatus,
}: TitleBarProps): React.ReactElement {
  const { apps, action } = useAppInstallStore()
  const [consoleOpen, setConsoleOpen] = useState(false)
  const actionText = action === "uninstall" ? "Uninstalling" : "Installing"

  const hasApps = apps.length > 0
  const isActive = apps.some((app) => app.status === "pending" || app.status === "installing")
  const hasErrors = apps.some((app) => app.status === "error")
  const currentApp = apps.find((app) => app.status === "installing")
  const remainingCount = apps.filter((app) => app.status === "pending").length
  const completedCount = apps.filter(
    (app) => app.status === "complete" || app.status === "error",
  ).length

  let downloadsTooltip = "No active downloads"

  if (hasApps) {
    if (isActive) {
      if (apps.length === 1) {
        downloadsTooltip = `${actionText} ${apps[0].name}`
      } else if (currentApp) {
        downloadsTooltip = `${actionText} ${currentApp.name}, ${remainingCount} left`
      } else {
        downloadsTooltip = `${actionText} ${apps.length} apps`
      }
    } else if (hasErrors) {
      downloadsTooltip = `Downloads finished with errors (${completedCount}/${apps.length})`
    } else {
      downloadsTooltip = `Downloads complete (${apps.length})`
    }
  }

  return (
    <>
      <InstallConsoleModal open={consoleOpen} onClose={() => setConsoleOpen(false)} />
      <div
        style={{ WebkitAppRegion: "drag" } as any}
        className="h-[50px] fixed top-0 left-0 right-0 flex justify-between items-center pl-4 bg-sparkle-bg z-50"
      >
        <div className="flex items-center gap-3 h-full pr-4">
          <button
            onClick={onToggleSidebar}
            className="h-7 w-7 inline-flex items-center justify-center text-sparkle-text-secondary hover:bg-sparkle-accent transition-colors rounded"
            style={{ WebkitAppRegion: "no-drag" } as any}
          >
            <Menu size={16} />
          </button>
          <img src={sparkleLogo} alt="Sparkle" className="h-5 w-5" />
          <span className="text-sparkle-text text-sm font-medium">Sparkle</span>
          <div className="bg-sparkle-card border border-sparkle-border-secondary p-1 rounded-xl w-16 text-center text-sm text-sparkle-text">
            Beta
          </div>
        </div>
        <div />

        <div className="flex" style={{ WebkitAppRegion: "no-drag" } as any}>
          <Tooltip side="bottom" content={downloadsTooltip}>
            <button
              onClick={() => setConsoleOpen(true)}
              className="h-12.5 w-12 inline-flex items-center justify-center text-sparkle-text-secondary hover:bg-sparkle-accent transition-colors relative"
              aria-label="Downloads"
            >
              <Download
                className={`w-5 h-5 ${isActive ? "text-sparkle-primary" : "text-sparkle-text-secondary"}`}
              />
              {hasApps && (
                <span
                  className={`absolute top-2 right-2 h-2 w-2 rounded-full ${
                    isActive ? "bg-sparkle-primary" : hasErrors ? "bg-red-500" : "bg-green-500"
                  }`}
                />
              )}
            </button>
          </Tooltip>
          <Tooltip
            side="left"
            content={adminStatus ? "Running as Administrator" : "Not running as Administrator"}
          >
            <div className="h-12.5 w-12 inline-flex items-center justify-center text-sparkle-text-secondary hover:bg-sparkle-accent transition-colors">
              {adminStatus ? (
                <Shield className="w-5 h-5 text-sparkle-primary fill-sparkle-primary" />
              ) : (
                <ShieldOff className="w-5 h-5 text-red-600" />
              )}
            </div>
          </Tooltip>
          <button
            onClick={minimize}
            className="h-12.5 w-12 inline-flex items-center justify-center text-sparkle-text-secondary hover:bg-sparkle-accent transition-colors"
          >
            <Minus size={16} />
          </button>
          <button
            onClick={toggleMaximize}
            className="h-12.5 w-12 inline-flex items-center justify-center text-sparkle-text-secondary hover:bg-sparkle-accent transition-colors"
          >
            <Square size={14} />
          </button>
          <button
            onClick={close}
            className="h-12.5 w-12 inline-flex items-center justify-center text-sparkle-text-secondary hover:bg-red-600 hover:text-white transition-colors"
          >
            <X size={16} />
          </button>
        </div>
      </div>
    </>
  )
}

export default TitleBar
