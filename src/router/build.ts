import type {
  AnyRootRouter,
  AnyRouter,
  JSONValues,
  Layout,
  Component,
  LoadFn,
  LoadHead,
  DOMBinderScript,
} from ".";
import { h } from "./h";
import { renderToString } from "./h/server";

const defaultHtml =
  '<!DOCTYPE html><html lang="en"><head>%head%</head><body>%body%</body></html>';

export interface BuildOptions {
  router: AnyRootRouter;
  htmlMarkup?: string;
}
/**
 *
 * @param parentRouter - Used internally for recursive calls, should not be provided by the user
 * @param serveRoutes - Used internally for recursive calls, should not be provided by the user
 * @param scriptsMap - Used internally for recursive calls, should not be provided by the user
 * @param isRoot - Used internally for recursive calls, should not be provided by the user
 * @returns An object mapping route paths to their corresponding request handlers, ready to be used in Bun.serve
 */
export default async function build(
  options: BuildOptions,
  parentRouters: AnyRouter[] = [],
  serveRoutes: Record<
    string,
    Bun.Serve.Handler<Bun.BunRequest<string>, Bun.Server<unknown>, Response>
  > = {},
  scriptsMap: Map<string, DOMBinderScript[]> = new Map(),
  isRoot = true,
) {
  const { router, htmlMarkup = defaultHtml } = options;

  const { routes, subrouters } = router;

  const parentRouters2 = parentRouters.concat(router);

  const parentLoad = parentRouters2
    .map((r) => r.options.load)
    .filter((l): l is LoadFn<string, string, JSONValues, JSONValues> => !!l)
    .reduce(
      (acc, load) => async (data) =>
        await load({
          ...data,
          parentData: await acc(data),
        }),
      (async ({ parentData }) => parentData) as LoadFn<
        string,
        string,
        any,
        any
      >,
    );

  const parentDomBinderScripts = parentRouters2
    .map((r) => r.options.domBinderScript)
    .filter((s): s is DOMBinderScript => !!s);

  const layoutComponents = parentRouters2
    .map((r) => r.options.layout)
    .filter((l): l is Layout<JSONValues> => !!l);

  const layoutComponent = layoutComponents.reduce(
    (acc, layout) =>
      ({ props, children }) =>
        h(acc, props, h(layout.component, props, ...children)),
    (({ children }) => ({
      fragment: children,
    })) as Component<JSONValues>,
  );

  for (const [path, route] of Object.entries(routes)) {
    console.log(`Registering route: ${path}`);

    const load =
      "load" in route
        ? route.load
        : ({ parentData }: { parentData: JSONValues }) => parentData;

    const domBinderScriptPath = toInternalPath(toEntrypoint(path, ".js"));
    const domBinderScript = `<script src="${domBinderScriptPath}" type="module" async></script>`;

    serveRoutes[path] = async (request, server) => {
      try {
        const head: LoadHead = {
          title: "",
          meta: new Map(),
          style: new Map(),
          link: new Map(),
          script: new Map(),
        };

        let parentData = await parentLoad({
          parentData: {},
          request,
          server,
          head,
        });

        const data = await load({ request, server, parentData, head });

        const content = h(layoutComponent, data, h(route.page.component, data));

        const bodyContent = renderToString(content);

        const headContent = renderHead(head);

        const html = htmlMarkup
          .replace("%body%", bodyContent + domBinderScript)
          .replace("%head%", headContent);

        return new Response(html, {
          headers: {
            "Content-Type": "text/html; charset=utf-8",
          },
        });
      } catch (e) {
        if (e instanceof Response) {
          return e;
        }
        throw e;
      }
    };
  }

  for (const [path, route] of Object.entries(routes)) {
    const domBinderScripts = parentDomBinderScripts.concat(
      route.domBinderScript || [],
    );

    if (domBinderScripts.length == 0) continue;

    scriptsMap.set(path, domBinderScripts);
  }

  for (const subrouter of subrouters) {
    await build(
      { router: subrouter, htmlMarkup },
      parentRouters2,
      serveRoutes,
      scriptsMap,
      false,
    );
  }

  if (isRoot) {
    console.log("Bundling DOM binder scripts...");

    const bundle = await bundleDOMBinderScripts(scriptsMap);

    for (const output of bundle.outputs) {
      serveRoutes[toInternalPath(output.path)] = () => new Response(output);
    }

    console.log("Build complete.");
  }

  return serveRoutes;
}

function toInternalPath(path: string) {
  return path.replace(/^\./, "/__");
}

function toEntrypoint(path: string, suffix: string) {
  return "." + path.replace(/:/g, "__") + suffix;
}

function getDOMBinderScriptImports(scripts: DOMBinderScript[]) {
  return scripts.map(
    (s, index) =>
      `import { refs as __${index} } from ${JSON.stringify(s.meta.path)};`,
  );
}

async function bundleDOMBinderScripts(
  scriptsMap: Map<string, DOMBinderScript[]>,
) {
  const entries: Record<string, string> = {};

  scriptsMap.forEach((scripts, key) => {
    const imports = getDOMBinderScriptImports(scripts);

    const entryKey = toEntrypoint(key, ".ts");

    entries[entryKey] = `
      ${imports.join("\n")}
        ${imports
          .map((_, index) => `__${index}.forEach(ref => ref.subscribe());`)
          .join("\n")}
    `;
  });

  return await Bun.build({
    entrypoints: Object.keys(entries),
    files: entries,
    minify: process.env.NODE_ENV === "production",
    target: "browser",
    metafile: true,
    splitting: true,
  });
}

function renderHead(head: LoadHead) {
  let result = "";

  if (head.title) {
    result += `<title>${head.title}</title>`;
  }

  head.meta.forEach((attributes) => {
    const attrs = Object.entries(attributes)
      .map(([key, value]) =>
        typeof value === "boolean" ? (value ? key : "") : `${key}="${value}"`,
      )
      .join(" ");
    result += `<meta ${attrs}/>`;
  });

  head.style.forEach((attributes) => {
    const attrs = Object.entries(attributes)
      .map(([key, value]) =>
        key === "innerContent"
          ? ""
          : typeof value === "boolean"
            ? value
              ? key
              : ""
            : `${key}="${value}"`,
      )
      .join(" ");
    result += `<style ${attrs}>${attributes.innerContent || ""}</style>`;
  });

  head.link.forEach((attributes) => {
    const attrs = Object.entries(attributes)
      .map(([key, value]) =>
        typeof value === "boolean" ? (value ? key : "") : `${key}="${value}"`,
      )
      .join(" ");
    result += `<link ${attrs}/>`;
  });

  head.script.forEach((attributes) => {
    const attrs = Object.entries(attributes)
      .map(([key, value]) =>
        key === "innerContent"
          ? ""
          : typeof value === "boolean"
            ? value
              ? key
              : ""
            : `${key}="${value}"`,
      )
      .join(" ");
    result += `<script ${attrs}>${attributes.innerContent || ""}</script>`;
  });

  return result;
}
