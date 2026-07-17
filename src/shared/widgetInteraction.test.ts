import { describe, expect, it } from "vitest";
import { isWidgetInteractionTarget } from "./widgetInteraction";

describe("standalone widget interaction contract", () => {
  it("keeps native and custom widget controls out of the window drag surface", () => {
    document.body.innerHTML = `
      <div id="card">
        <button><span id="button-icon">edit</span></button>
        <label id="label"><input id="input" /></label>
        <select id="select"><option>one</option></select>
        <div role="dialog"><div id="dialog-content">editor</div></div>
        <div contenteditable="true" id="editable">text</div>
        <video id="video"></video>
        <div data-widget-interactive id="custom-control"></div>
        <div id="plain-content"></div>
      </div>
    `;

    for (const id of [
      "button-icon",
      "label",
      "input",
      "select",
      "dialog-content",
      "editable",
      "video",
      "custom-control",
    ]) {
      expect(isWidgetInteractionTarget(document.getElementById(id)!)).toBe(true);
    }
    expect(isWidgetInteractionTarget(document.getElementById("plain-content")!)).toBe(false);
  });
});
