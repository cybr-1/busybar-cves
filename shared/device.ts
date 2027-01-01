import manifest from "../src/appmeta/manifest.json" with { type: "json" };

/**
 * A deliberately small client for the device endpoints this app uses. The full
 * @busy-app/busy-lib client would take a large share of the app's 128 KiB heap.
 */
const API = `http://${__BUSY_ADDR__}/api`;

export type TextElement = {
  id: string;
  type: "text";
  x: number;
  y: number;
  align: "top_left" | "top_right";
  font: "small";
  color: string;
  text: string;
  width?: number;
  scroll_rate?: number;
  scroll_start_delay?: number;
  scroll_repeat_delay?: number;
};

export type AnimationElement = {
  id: string;
  type: "animation";
  x: number;
  y: number;
  align: "top_left";
  path: string;
  section: string;
  loop: boolean;
  z_index?: number;
  /** Seconds until the device removes the element. */
  timeout?: number;
};

export type Element = TextElement | AnimationElement;

/** `led` blinks the status light in that colour. */
export async function draw(elements: Element[], led?: string): Promise<void> {
  const res = await fetch(`${API}/display/draw`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      application_name: manifest.id,
      priority: 50,
      led_notification_color: led,
      elements,
    }),
  });
  if (!res.ok) throw new Error(`display/draw: HTTP ${res.status}`);
}

/** A sound that ships with the firmware, so the app does not have to carry one. */
export async function playChime(): Promise<void> {
  const res = await fetch(`${API}/audio/play`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      application_name: manifest.id,
      stock_path: "shared/sounds/calendar_event_starts.snd",
    }),
  });
  if (!res.ok) throw new Error(`audio/play: HTTP ${res.status}`);
}

export async function stopSound(): Promise<void> {
  await fetch(`${API}/audio/play`, { method: "DELETE" });
}

export async function readSettings(): Promise<{ version: number; values: Record<string, unknown> }> {
  const res = await fetch(`${API}/apps/settings?app_id=${manifest.id}`);
  if (!res.ok) throw new Error(`apps/settings: HTTP ${res.status}`);
  return (await res.json()) as { version: number; values: Record<string, unknown> };
}
