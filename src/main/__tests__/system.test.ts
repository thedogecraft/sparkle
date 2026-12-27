import { describe, it, expect, vi, beforeEach } from "vitest"

vi.mock("electron-log", () => ({
  default: { log: vi.fn(), error: vi.fn(), warn: vi.fn() },
  log: vi.fn(), error: vi.fn(), warn: vi.fn(),
}))

vi.mock("electron", () => ({
  app: { getPath: vi.fn(() => ""), getAppPath: vi.fn(() => "") },
  shell: { openPath: vi.fn(), openExternal: vi.fn() },
  ipcMain: { handle: vi.fn(), removeHandler: vi.fn() },
}))

const mockExecFile = vi.fn()
vi.mock("child_process", () => ({
  execFile: mockExecFile,
  exec: vi.fn(),
}))

const mockExecutePowerShell = vi.fn()
vi.mock("@main/powershell", () => ({
  executePowerShell: mockExecutePowerShell,
}))

const { ensureWingetScript, ensureWinget, checkWinget } = await import("@main/system")

beforeEach(() => {
  vi.clearAllMocks()
})

describe("ensureWingetScript", () => {
  it("does not pass -TimeoutSec to Start-BitsTransfer", () => {
    expect(ensureWingetScript).not.toContain(
      "Start-BitsTransfer -Source $downloadUrl -Destination $tempFile -TimeoutSec 120",
    )
    expect(ensureWingetScript).not.toMatch(/Start-BitsTransfer[\s\S]*?-TimeoutSec/)
    expect(ensureWingetScript).toContain(
      "Invoke-WebRequest -Uri $downloadUrl -OutFile $tempFile -TimeoutSec 120 -UseBasicParsing",
    )
  })
})

describe("ensureWinget", () => {
  it("propagates failure when PowerShell exits non-zero", async () => {
    mockExecutePowerShell.mockResolvedValue({
      success: false,
      error: "Process exited with code 1",
    })

    const result = await ensureWinget()

    expect(result).toEqual({ success: false, error: "Process exited with code 1" })
    expect(mockExecutePowerShell).toHaveBeenCalledWith({
      script: ensureWingetScript,
      name: "Ensure-Winget",
    })
  })

  it("propagates success when PowerShell exits zero", async () => {
    mockExecutePowerShell.mockResolvedValue({ success: true, output: "Winget is already installed." })

    const result = await ensureWinget()

    expect(result).toEqual({ success: true, output: "Winget is already installed." })
  })
})

describe("checkWinget", () => {
  it("returns installed=true when winget command succeeds", async () => {
    mockExecFile.mockImplementation((_cmd, _args, callback) => {
      callback(null, "v1.2.3", "")
    })

    const result = await checkWinget()

    expect(result).toEqual({ success: true, installed: true })
    expect(mockExecFile).toHaveBeenCalledWith("winget", ["--version"], expect.any(Function))
  })

  it("returns installed=false when winget command fails", async () => {
    mockExecFile.mockImplementation((_cmd, _args, callback) => {
      callback(new Error("not found"))
    })

    const result = await checkWinget()

    expect(result).toEqual({ success: true, installed: false })
  })

  it("calls execFile with correct arguments", async () => {
    mockExecFile.mockImplementation((_cmd, _args, callback) => {
      callback(null, "v1.2.3", "")
    })

    await checkWinget()

    expect(mockExecFile).toHaveBeenCalledWith("winget", ["--version"], expect.any(Function))
  })
})
