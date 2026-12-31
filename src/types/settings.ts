// PostHog (ph_*) and survey (seenSurvey_*) keys are owned by the analytics SDK
// and must stay in the renderer's localStorage, never in settings.json.
export type SettingsRecord = Record<string, string>

export interface SettingsInitResult {
  settings: SettingsRecord
  migratedKeys: string[]
}

const EXCLUDED_KEY_PATTERNS = [/ph_/i, /seenSurvey_/i]

export function isExcludedSettingKey(key: string): boolean {
  return EXCLUDED_KEY_PATTERNS.some((pattern) => pattern.test(key))
}

export function filterSettings(entries: Record<string, unknown>): Record<string, string> {
  const result: Record<string, string> = {}
  for (const [key, value] of Object.entries(entries)) {
    if (typeof value === "string" && !isExcludedSettingKey(key)) {
      result[key] = value
    }
  }
  return result
}
