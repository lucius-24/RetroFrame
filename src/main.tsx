import React from "react";
import ReactDOM from "react-dom/client";
import { HomePage } from "./pages/HomePage";
import { WidgetDisplay } from "./WidgetDisplay";
import "./styles/pages.css";

const params = new URLSearchParams(window.location.search);
const isWidgetDisplay = params.has("widget");

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    {isWidgetDisplay ? <WidgetDisplay /> : <HomePage />}
  </React.StrictMode>,
);
