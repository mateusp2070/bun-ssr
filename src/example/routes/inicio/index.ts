import { h } from "~router/h";
import type { Component } from "~router/index";
import { inicioAtom } from "./store";
import * as dom from "./dom";

export const component: Component = () =>
  h("button", dom.contentRef.ref, { content: inicioAtom.get("content") });

export const meta = import.meta;

export { dom };
