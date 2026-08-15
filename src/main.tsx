import React, { lazy, Suspense } from "react";
import ReactDOM from "react-dom/client";
import "./styles/fonts.css";
import "./App.css";
import "./widgets/widgets.css";
// pages.css 必须最后导入，确保覆盖所有组件级 CSS (widgets.css 等)
import "./styles/pages.css";
// liquidGlass.css 在 pages.css 之后导入：液态玻璃皮肤覆盖材质，布局仍由上述文件定义
import "./styles/liquidGlass.css";
import retroFrameLogo from "./assets/retroframe-logo.png";
import {
  applyAppearanceSettings,
  DEFAULT_APPEARANCE_SETTINGS,
  listenForMarketColorMode,
  loadAndApplyAppearanceSettings,
} from "./shared/appSettings";

applyAppearanceSettings(DEFAULT_APPEARANCE_SETTINGS);
void loadAndApplyAppearanceSettings().catch(() => {
  // Defaults are already applied. A database failure must not block startup.
});
void listenForMarketColorMode().catch(() => {
  // Cross-window live updates are best-effort; persisted settings still load on restart.
});

const params = new URLSearchParams(window.location.search);
const widgetParam = params.get("widget");
const isWidgetDisplay = widgetParam != null && widgetParam.trim() !== "";

const HomePage = lazy(() =>
  import("./pages/HomePage").then((module) => ({ default: module.HomePage })),
);
const WidgetDisplay = lazy(() =>
  import("./WidgetDisplay").then((module) => ({ default: module.WidgetDisplay })),
);

// 如果有 widget 参数但值为空，立即尝试关闭窗口
if (params.has("widget") && !isWidgetDisplay) {
  import("@tauri-apps/api/window")
    .then(({ getCurrentWindow }) => {
      getCurrentWindow()
        .close()
        .catch(() => {});
    })
    .catch(() => {});
}

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <Suspense
      fallback={
        <div className="app-loading app-loading-brand" role="status">
          <img src={retroFrameLogo} alt="" />
          正在加载 RetroFrame…
        </div>
      }
    >
      {isWidgetDisplay ? <WidgetDisplay /> : <HomePage />}
    </Suspense>
  </React.StrictMode>,
);
