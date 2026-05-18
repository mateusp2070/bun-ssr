import type { HNode } from ".";
import { selfClosingTags } from "./selfClosingTags";

export function render(
  element: HNode,
  container: Element,
): { element: Element | null; unmount: () => void } {
  if (!element) {
    return { element: null, unmount: () => {} };
  }

  if ("content" in element) {
    container.textContent = String(element.content);
    return { element: null, unmount: () => {} };
  }

  if ("html" in element) {
    container.innerHTML = String(element.html);
    return { element: null, unmount: () => {} };
  }

  if ("fragment" in element) {
    const fragmentUnmounts = element.fragment
      .map((child) => render(child, container))
      .filter(({ unmount }) => !!unmount) as { unmount: () => void }[];

    return {
      element: null,
      unmount() {
        fragmentUnmounts.forEach((unmount) => unmount.unmount());
      },
    };
  }

  const { tag, props, children } = element;

  if (typeof tag === "function") {
    return render(tag({ props, children }), container);
  }

  const el = document.createElement(tag);

  Object.entries(props).forEach(([key, value]) => {
    if (typeof value === "boolean") {
      el.toggleAttribute(key, value);
      return;
    }
    el.setAttribute(key, String(value));
  });

  if (!selfClosingTags.includes(tag)) {
    children.forEach((child) => render(child, el));
  }

  container.appendChild(el);

  return {
    element: el,
    unmount() {
      el.remove();
    },
  };
}
