export type Settings = {
  /** Lower-case vendor or product names to alert for; empty means all. */
  watch: string[];
  checkMs: number;
  effects: boolean;
  alertSound: boolean;
};

/** Must match "version" in appmeta/settings.json. Raising it discards what the user has set. */
const VERSION = 1;

/** Defaults mirror appmeta/settings.json. */
export function parseSettings(values: Record<string, unknown>): Settings {
  const minutes = typeof values.check_minutes === "number" ? values.check_minutes : 30;
  const watch = typeof values.watch === "string" ? values.watch : "";
  return {
    watch: watch
      .split(",")
      .map((name) => name.trim().toLowerCase())
      .filter((name) => name !== ""),
    checkMs: Math.max(10, minutes) * 60 * 1000,
    effects: values.effects !== false,
    alertSound: values.alert_sound === true,
  };
}

export function readValues(stored: { version: number; values: Record<string, unknown> }): Settings {
  return parseSettings(stored.version === VERSION ? stored.values : {});
}
