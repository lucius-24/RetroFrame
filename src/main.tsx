import React from "react";
import ReactDOM from "react-dom/client";
import { HomePage } from "./pages/HomePage";
import { WidgetDisplay } from "./WidgetDisplay";
import "./App.css";
import "./widgets/widgets.css";
// pages.css 必须最后导入，确保覆盖所有组件级 CSS (widgets.css 等)
import "./styles/pages.css";

const params = new URLSearchParams(window.location.search);
const isWidgetDisplay = params.has("widget");

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    {isWidgetDisplay ? <WidgetDisplay /> : <HomePage />}
  </React.StrictMode>,
);
