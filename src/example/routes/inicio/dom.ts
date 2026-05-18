import { DOMBinder } from "~router/h/reactive";
import { inicioAtom } from "./store";

const binder = new DOMBinder(inicioAtom);

export const contentRef = binder.ref("content", (element) => {
  element.addEventListener("click", () => {
    inicioAtom.set({ content: "Clicado!" });
  });

  return (newValue) => {
    element.textContent = newValue;
  };
});

export const refs = [contentRef];

export const meta = import.meta;
