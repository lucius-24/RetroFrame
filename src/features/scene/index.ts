export {
  getAllScenes,
  getCurrentScene,
  setCurrentScene,
  onSceneChange,
  initScene,
  createCustomScene,
  addWidgetToScene,
  removeWidgetFromScene,
  resizeWidgetInScene,
  canPlaceWidgetInScene,
  deleteCustomScene,
  BUILTIN_SCENES,
  SCENE_GRID,
  SCENE_WIDGET_SIZES,
  WIDGET_SIZES,
} from "./sceneStore";
export type { SceneConfig, WidgetSlot, WidgetSizeKey, SceneWidgetSizeKey } from "./sceneStore";
