import { Router } from "~router/index";
import * as layout from "./layout";
import * as inicio from "./routes/inicio";
import build from "~router/build";
import html from "./index.html" with { type: "text" };

const router = new Router({
  layout,
  load({ head, parentData }) {
    head.title = "Aplicação";
    return parentData;
  },
}).route({
  path: "/inicio",
  page: inicio,
  domBinderScript: inicio.dom,
  load({ head }) {
    head.title = "Início";
    return {
      title: "Início",
    };
  },
});

Bun.serve({
  routes: await build({ router, htmlMarkup: html as unknown as string }),
  development: true,
});
