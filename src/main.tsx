import React from "react";
import ReactDOM from "react-dom/client";
import { HomePage } from "./pages/HomePage";
import { WidgetDisplay } from "./WidgetDisplay";
import "./App.css";
import "./widgets/widgets.css";
// pages.css 必须最后导入，确保覆盖所有组件级 CSS (widgets.css 等)
import "./styles/pages.css";

const params = new URLSearchParams(window.location.search);
const widgetParam = params.get("widget");
const isWidgetDisplay = widgetParam != null && widgetParam.trim() !== "";

// 如果有 widget 参数但值为空，立即尝试关闭窗口
if (params.has("widget") && !isWidgetDisplay) {
  import("@tauri-apps/api/window").then(({ getCurrentWindow }) => {
    getCurrentWindow().close().catch(() => {});
  }).catch(() => {});
}

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    {isWidgetDisplay ? <WidgetDisplay /> : <HomePage />}
  </React.StrictMode>,
);
