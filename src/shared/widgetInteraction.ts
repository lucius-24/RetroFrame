export const WIDGET_INTERACTIVE_SELECTOR = [
  "button",
  "input",
  "select",
  "textarea",
  "a",
  "label",
  "summary",
  "audio",
  "video",
  '[contenteditable="true"]',
  '[role="button"]',
  '[role="dialog"]',
  "[data-widget-interactive]",
  ".market-editor",
  ".ms-mode-btn",
  ".widget-ctrl-btn",
  ".widget-size-btn",
  ".widget-size-picker",
  ".widget-monitor-picker",
  ".widget-monitor-btn",
  ".auto-rule-delete",
].join(", ");

export function isWidgetInteractionTarget(target: HTMLElement): boolean {
  return target.closest(WIDGET_INTERACTIVE_SELECTOR) !== null;
}
