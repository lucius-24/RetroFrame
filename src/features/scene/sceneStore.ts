import { create } from "zustand";
import { invoke } from "@tauri-apps/api/core";

// ── Types ────────────────────────────────────────────────────────

export interface WidgetInstance {
  id: string;
  scene_id: string;
  widget_type: string;
  plugin_id: string | null;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  z_index: number;
  rotation: number;
  style_config: string;
  data_config: string;
  behavior_config: string;
  window_config: string;
  enabled: boolean;
  created_at: string;
  updated_at: string;
}

export interface SceneWithWidgets {
  scene_id: string;
  scene_name: string;
  description: string;
  layout_mode: string;
  monitor_id: string | null;
  background_config: string;
  widgets: WidgetInstance[];
}

export type SceneState = "inactive" | "loading" | "active" | "error";

// ── Store ────────────────────────────────────────────────────────

interface SceneStore {
  // State
  activeScene: SceneWithWidgets | null;
  sceneState: SceneState;
  error: string | null;

  // Actions
  loadScene: (sceneId: string) => Promise<void>;
  unloadScene: () => void;
  setActiveScene: (scene: SceneWithWidgets) => void;
}

export const useSceneStore = create<SceneStore>((set) => ({
  activeScene: null,
  sceneState: "inactive",
  error: null,

  loadScene: async (sceneId: string) => {
    set({ sceneState: "loading", error: null });
    try {
      const scene = await invoke<SceneWithWidgets>("load_scene", { sceneId });
      set({ activeScene: scene, sceneState: "active" });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      set({ sceneState: "error", error: message });
    }
  },

  unloadScene: () => {
    set({ activeScene: null, sceneState: "inactive", error: null });
  },

  setActiveScene: (scene: SceneWithWidgets) => {
    set({ activeScene: scene, sceneState: "active" });
  },
}));
