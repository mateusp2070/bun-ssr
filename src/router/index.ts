import type { HFunction } from "./h";
import type { DOMBinderRef } from "./h/reactive";

export type Component<in Data extends JSONValues = {}> = HFunction<Data>;

export interface Page<in Data extends JSONValues = {}> {
  component: Component<Data>;
  meta: ImportMeta;
}

export interface Layout<in Data extends JSONValues = {}> {
  component: Component<Data>;
  meta: ImportMeta;
}

export interface DOMBinderScript {
  refs: DOMBinderRef[];
  meta: ImportMeta;
}

export interface RouterOptions<
  in out BasePath extends string = string,
  in out LoadData extends JSONValues = JSONValues,
  in out ParentLoadData extends JSONValues = JSONValues,
> {
  basePath?: BasePath;
  layout?: Layout<LoadData>;
  load?: LoadFn<BasePath, string, LoadData, ParentLoadData>;
  domBinderScript?: DOMBinderScript;
}

export interface JSONValues {
  [key: string]:
    | string
    | number
    | boolean
    | Date
    | null
    | JSONValues
    | Array<string | number | boolean | Date | null | JSONValues>;
}

export type Action<in out Path extends string = string> = (
  data: FormData,
  request: Bun.BunRequest<Path>,
  server: Bun.Server<unknown>,
) => JSONValues | Promise<JSONValues | void> | void;

export type ActionRecord<
  in out BasePath extends string,
  in out Path extends string,
> = Record<string, Action<`${BasePath}${Path}`>>;

export interface BaseRouteOptions<
  in BasePath extends string,
  in out Path extends string,
  out Actions extends ActionRecord<BasePath, Path>,
> {
  path: Path;
  actions?: Actions;
  prerender?: boolean;
  revalidate?: number;
  domBinderScript?: DOMBinderScript;
}

export interface LoadHead {
  title: string;
  meta: Map<string, Record<string, string | boolean>>;
  style: Map<
    string,
    Record<string, string | boolean> & { innerContent?: string }
  >;
  link: Map<string, Record<string, string | boolean>>;
  script: Map<
    string,
    Record<string, string | boolean> & { innerContent?: string }
  >;
}

export interface LoadFnData<
  in out BasePath extends string,
  in out Path extends string,
  in out ParentLoadData extends JSONValues,
> {
  parentData: ParentLoadData;
  request: Bun.BunRequest<`${BasePath}${Path}`>;
  server: Bun.Server<unknown>;
  head: LoadHead;
}

export type LoadFn<
  in out BasePath extends string,
  in out Path extends string,
  out LoadData extends JSONValues,
  in out ParentLoadData extends JSONValues = {},
> = (
  data: LoadFnData<BasePath, Path, ParentLoadData>,
) => (LoadData & ParentLoadData) | Promise<LoadData & ParentLoadData>;

export interface RouteOptionsWithLoad<
  in out BasePath extends string = string,
  in out Path extends string = string,
  in out RouteLoadData extends JSONValues = JSONValues,
  in out ParentLoadData extends JSONValues = JSONValues,
  out Actions extends ActionRecord<BasePath, Path> = {},
> extends BaseRouteOptions<BasePath, Path, Actions> {
  load: LoadFn<BasePath, Path, RouteLoadData, ParentLoadData>;
  page: Page<RouteLoadData>;
}

export interface RouteOptionsWithoutLoad<
  in out BasePath extends string = string,
  in out Path extends string = string,
  in ParentLoadData extends JSONValues = JSONValues,
  in out Actions extends ActionRecord<BasePath, Path> = {},
> extends BaseRouteOptions<BasePath, Path, Actions> {
  page: Page<ParentLoadData>;
}

export type AnyRouteOptions =
  | RouteOptionsWithLoad<
      any,
      any,
      JSONValues,
      JSONValues,
      ActionRecord<any, any>
    >
  | RouteOptionsWithoutLoad<any, any, JSONValues, ActionRecord<any, any>>;

export type AnyRouter = Router<any, JSONValues, JSONValues>;

export type AnyRootRouter = Router<any, {}, JSONValues>;

export type GroupOptions<
  ParentBasePath extends string,
  GroupBasePath extends string,
  LoadData extends JSONValues,
  ParentLoadData extends JSONValues,
> = Omit<
  RouterOptions<`${ParentBasePath}${GroupBasePath}`, LoadData, ParentLoadData>,
  "basePath"
> & {
  basePath: GroupBasePath;
};

export class Router<
  in out BasePath extends string = "",
  in out ParentLoadData extends JSONValues = {},
  in out LoadData extends JSONValues = ParentLoadData,
> {
  routes: Record<string, AnyRouteOptions> = {};
  subrouters: Array<AnyRouter> = [];

  constructor(
    public options: RouterOptions<BasePath, LoadData, ParentLoadData> = {},
  ) {}

  route<
    Path extends string,
    RouteLoadData extends JSONValues,
    Actions extends ActionRecord<BasePath, Path>,
  >(
    options: RouteOptionsWithLoad<
      BasePath,
      Path,
      RouteLoadData,
      LoadData,
      Actions
    >,
  ): this;

  route<Path extends string, Actions extends ActionRecord<BasePath, Path>>(
    options: RouteOptionsWithoutLoad<BasePath, Path, LoadData, Actions>,
  ): this;

  route(options: AnyRouteOptions): this {
    const fullPath = `${this.options.basePath || ""}${options.path}`;

    if (fullPath in this.routes) {
      throw new Error(`Route '${fullPath}' is already defined`);
    }

    this.routes[fullPath] = options;

    return this;
  }

  group<GroupLoadData extends JSONValues, GroupBasePath extends string>(
    options: GroupOptions<BasePath, GroupBasePath, GroupLoadData, LoadData>,
    cb: (
      router: Router<`${BasePath}${GroupBasePath}`, LoadData, GroupLoadData>,
    ) => void,
  ): this {
    if (!options.basePath) {
      throw new Error("Group basePath is required");
    }

    const fullPath =
      `${this.options.basePath || ""}${options.basePath}` as `${BasePath}${GroupBasePath}`;

    const subrouter = new Router({
      ...options,
      basePath: fullPath,
    });

    this.subrouters.push(subrouter as unknown as AnyRouter);

    cb(subrouter);

    return this;
  }
}
