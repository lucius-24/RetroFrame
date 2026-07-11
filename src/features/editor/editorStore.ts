import { create } from "zustand";
import { invoke } from "@tauri-apps/api/core";

// ── Types ────────────────────────────────────────────────────────

export interface EditorWidget {
  id: string;
  widget_type: string;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  z_index: number;
  rotation: number;
  style_config: string;
  data_config: string;
  enabled: boolean;
}

interface HistoryEntry {
  widgets: EditorWidget[];
  timestamp: number;
}

// ── Store ────────────────────────────────────────────────────────

interface EditorStore {
  // Scene
  sceneId: string | null;
  sceneName: string;

  // Widgets
  widgets: EditorWidget[];
  selectedId: string | null;

  // History
  history: HistoryEntry[];
  historyIndex: number;

  // Canvas
  zoom: number;
  panX: number;
  panY: number;
  showGrid: boolean;
  snapToGrid: boolean;
  gridSize: number;

  // Dirty
  isDirty: boolean;
  isSaving: boolean;
  saveError: string | null;
  lastSavedAt: number | null;

  // Actions
  setScene: (sceneId: string, sceneName: string, widgets: EditorWidget[]) => void;
  selectWidget: (id: string | null) => void;
  updateWidget: (id: string, updates: Partial<EditorWidget>) => void;
  addWidget: (widget: EditorWidget) => void;
  removeWidget: (id: string) => void;
  reorderWidget: (id: string, newZIndex: number) => void;

  // Canvas actions
  setZoom: (zoom: number) => void;
  setPan: (x: number, y: number) => void;
  toggleGrid: () => void;
  toggleSnap: () => void;

  // History
  undo: () => void;
  redo: () => void;
  pushHistory: () => void;
  markSaved: () => void;

  // Save
  saveScene: () => Promise<void>;
}

function cloneWidgets(widgets: EditorWidget[]): EditorWidget[] {
  return widgets.map((w) => ({ ...w }));
}

export const useEditorStore = create<EditorStore>((set, get) => ({
  sceneId: null,
  sceneName: "",
  widgets: [],
  selectedId: null,
  history: [],
  historyIndex: -1,
  zoom: 1,
  panX: 0,
  panY: 0,
  showGrid: true,
  snapToGrid: true,
  gridSize: 20,
  isDirty: false,
  isSaving: false,
  saveError: null,
  lastSavedAt: null,

  setScene: (sceneId, sceneName, widgets) => {
    const entry: HistoryEntry = {
      widgets: cloneWidgets(widgets),
      timestamp: Date.now(),
    };
    set({
      sceneId,
      sceneName,
      widgets,
      selectedId: null,
      history: [entry],
      historyIndex: 0,
      isDirty: false,
      isSaving: false,
      saveError: null,
      lastSavedAt: null,
    });
  },

  selectWidget: (id) => set({ selectedId: id }),

  updateWidget: (id, updates) => {
    const { widgets } = get();
    const next = widgets.map((w) => (w.id === id ? { ...w, ...updates } : w));
    set({ widgets: next, isDirty: true });
  },

  addWidget: (widget) => {
    const { widgets } = get();
    set({ widgets: [...widgets, widget], isDirty: true });
    get().pushHistory();
  },

  removeWidget: (id) => {
    const { widgets, selectedId } = get();
    set({
      widgets: widgets.filter((w) => w.id !== id),
      selectedId: selectedId === id ? null : selectedId,
      isDirty: true,
    });
    get().pushHistory();
  },

  reorderWidget: (id, newZIndex) => {
    get().updateWidget(id, { z_index: newZIndex });
    get().pushHistory();
  },

  setZoom: (zoom) => set({ zoom: Math.max(0.25, Math.min(3, zoom)) }),
  setPan: (x, y) => set({ panX: x, panY: y }),
  toggleGrid: () => set((s) => ({ showGrid: !s.showGrid })),
  toggleSnap: () => set((s) => ({ snapToGrid: !s.snapToGrid })),

  pushHistory: () => {
    const { widgets, history, historyIndex } = get();
    const entry: HistoryEntry = {
      widgets: cloneWidgets(widgets),
      timestamp: Date.now(),
    };
    const next = history.slice(0, historyIndex + 1);
    next.push(entry);
    // Keep max 50 entries
    if (next.length > 50) next.shift();
    set({ history: next, historyIndex: next.length - 1 });
  },

  undo: () => {
    const { historyIndex, history } = get();
    if (historyIndex <= 0) return;
    const idx = historyIndex - 1;
    set({
      widgets: cloneWidgets(history[idx].widgets),
      historyIndex: idx,
      selectedId: null,
      isDirty: true,
    });
  },

  redo: () => {
    const { historyIndex, history } = get();
    if (historyIndex >= history.length - 1) return;
    const idx = historyIndex + 1;
    set({
      widgets: cloneWidgets(history[idx].widgets),
      historyIndex: idx,
      selectedId: null,
      isDirty: true,
    });
  },

  markSaved: () =>
    set({ isDirty: false, isSaving: false, saveError: null, lastSavedAt: Date.now() }),

  saveScene: async () => {
    const { sceneId, widgets } = get();
    if (!sceneId) return;
    set({ isSaving: true, saveError: null });
    try {
      const saved = await invoke<EditorWidget[]>("save_scene_widgets", {
        sceneId,
        widgets,
      });
      set({
        widgets: saved,
        isDirty: false,
        isSaving: false,
        saveError: null,
        lastSavedAt: Date.now(),
      });
    } catch (error) {
      set({ isSaving: false, saveError: error instanceof Error ? error.message : String(error) });
      throw error;
    }
  },
}));
