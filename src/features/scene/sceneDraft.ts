import {
  SCENE_GRID,
  SCENE_WIDGET_SIZES,
  type SceneWidgetSizeKey,
  type WidgetSlot,
} from "./sceneStore";

type Rect = Pick<WidgetSlot, "x" | "y" | "w" | "h">;

let draftSequence = 0;

function overlaps(a: Rect, b: Rect) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function fits(widgets: WidgetSlot[], candidate: Rect, excludingId?: string) {
  return (
    candidate.x >= 0 &&
    candidate.y >= 0 &&
    candidate.x + candidate.w <= SCENE_GRID.columns &&
    candidate.y + candidate.h <= SCENE_GRID.rows &&
    !widgets.some((widget) => widget.id !== excludingId && overlaps(candidate, widget))
  );
}

export function findDraftPosition(
  widgets: WidgetSlot[],
  size: Pick<Rect, "w" | "h">,
  excludingId?: string,
) {
  for (let y = 0; y <= SCENE_GRID.rows - size.h; y += 1) {
    for (let x = 0; x <= SCENE_GRID.columns - size.w; x += 1) {
      if (fits(widgets, { x, y, w: size.w, h: size.h }, excludingId)) return { x, y };
    }
  }
  return null;
}

export function cloneDraftWidgets(widgets: WidgetSlot[]): WidgetSlot[] {
  return widgets.map((widget) => ({
    ...widget,
    id: `draft-${Date.now()}-${draftSequence++}`,
  }));
}

export function addDraftWidget(
  widgets: WidgetSlot[],
  widgetId: string,
  sizeKey: SceneWidgetSizeKey,
): WidgetSlot[] | null {
  const size = SCENE_WIDGET_SIZES[sizeKey];
  const position = findDraftPosition(widgets, size);
  if (!position) return null;
  return [
    ...widgets,
    {
      id: `draft-${Date.now()}-${draftSequence++}`,
      widgetId,
      ...position,
      w: size.w,
      h: size.h,
    },
  ];
}

export function resizeDraftWidget(
  widgets: WidgetSlot[],
  slotId: string,
  sizeKey: SceneWidgetSizeKey,
): WidgetSlot[] | null {
  const target = widgets.find((widget) => widget.id === slotId);
  if (!target) return null;
  const size = SCENE_WIDGET_SIZES[sizeKey];
  const current = { x: target.x, y: target.y, w: size.w, h: size.h };
  const position = fits(widgets, current, slotId)
    ? { x: target.x, y: target.y }
    : findDraftPosition(widgets, size, slotId);
  if (!position) return null;
  return widgets.map((widget) =>
    widget.id === slotId ? { ...widget, ...position, w: size.w, h: size.h } : widget,
  );
}

export function moveDraftWidget(
  widgets: WidgetSlot[],
  slotId: string,
  x: number,
  y: number,
): WidgetSlot[] | null {
  const target = widgets.find((widget) => widget.id === slotId);
  if (!target) return null;
  const candidate = { x, y, w: target.w, h: target.h };
  if (!fits(widgets, candidate, slotId)) return null;
  return widgets.map((widget) => (widget.id === slotId ? { ...widget, x, y } : widget));
}

export function repackDraftWidgets(widgets: WidgetSlot[]): WidgetSlot[] | null {
  const packed: WidgetSlot[] = [];
  for (const widget of widgets) {
    const position = findDraftPosition(packed, widget);
    if (!position) return null;
    packed.push({ ...widget, ...position });
  }
  return packed;
}

export function getDraftUsage(widgets: WidgetSlot[]) {
  return widgets.reduce((total, widget) => total + widget.w * widget.h, 0);
}

export function getDraftSizeKey(widget: WidgetSlot): SceneWidgetSizeKey | null {
  const match = Object.entries(SCENE_WIDGET_SIZES).find(
    ([, size]) => size.w === widget.w && size.h === widget.h,
  );
  return (match?.[0] as SceneWidgetSizeKey | undefined) || null;
}
