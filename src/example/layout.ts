import { h } from "~router/h";
import type { Component } from "../router";

export const component: Component = ({ children }) =>
  h("div", {}, h("p", {}, { content: "Este é o layout" }), children);

export const meta = import.meta;
