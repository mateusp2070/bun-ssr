import { escapeHTML } from "bun";
import type { HNode } from ".";
import { selfClosingTags } from "./selfClosingTags";

export function renderToString(element: HNode): string {
  if (!element) {
    return "";
  }

  if ("content" in element) {
    return escapeHTML(String(element.content));
  }

  if ("html" in element) {
    return String(element.html);
  }

  if ("fragment" in element) {
    return element.fragment.map(renderToString).join("");
  }

  const { tag, props, children } = element;

  if (typeof tag === "function") {
    return renderToString(tag({ props, children }));
  }

  const propsString = Object.entries(props)
    .map(([key, value]) => {
      if (typeof value === "boolean") {
        return value ? key : "";
      }
      return `${key}="${String(value).replace(/"/g, "&quot;")}"`;
    })
    .filter(Boolean)
    .join(" ");

  if (selfClosingTags.includes(tag)) {
    return `<${tag}${propsString ? " " + propsString : ""} />`;
  }

  const childrenString = children.map(renderToString).join("");

  return `<${tag}${propsString ? " " + propsString : ""}>${childrenString}</${tag}>`;
}
