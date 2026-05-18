import type { JSONValues } from "..";

export class Reactive<T> {
  value: T;
  subscribers: Set<(value: T) => void> = new Set();

  constructor(initialValue: T) {
    this.value = initialValue;
  }

  get() {
    return this.value;
  }

  set(newValue: T) {
    if (newValue !== this.value) {
      this.value = newValue;
      this.notify();
    }
  }

  subscribe(callback: (value: T) => void) {
    this.subscribers.add(callback);
    return () => {
      this.subscribers.delete(callback);
    };
  }

  notify() {
    this.subscribers.forEach((cb) => cb(this.value));
  }
}

export type ComputedCallbackEvent<T extends JSONValues, K extends keyof T> = {
  [P in K]: {
    key: P;
    newValue: T[P];
    oldValue: T[P];
  };
}[K];

export type ComputedCallback<T extends JSONValues, K extends keyof T> = (
  event: ComputedCallbackEvent<T, K>,
) => void;

export class ReactiveStore<T extends JSONValues> {
  store: Reactive<T>;
  subscribers: Map<
    keyof T,
    Set<(newValue: T[keyof T], oldValue: T[keyof T]) => void>
  >;

  constructor(initialValue: T) {
    this.store = new Reactive(initialValue);
    this.subscribers = new Map();
  }

  set(updates: Partial<T>) {
    const current = this.store.get();
    const next = { ...current, ...updates } as T;
    const changed = Object.keys(updates);

    this.store.set(next);

    changed.forEach((key) => {
      this.subscribers
        .get(key)
        ?.forEach((cb) =>
          cb(next[key] as T[typeof key], current[key] as T[typeof key]),
        );
    });
  }

  computed<K extends (keyof T)[], P extends K[number]>(
    keys: [...K],
    callback: ComputedCallback<T, P>,
  ) {
    const unsubscribers: (() => void)[] = [];
    const setKeys = new Set(keys);

    setKeys.forEach((key) => {
      unsubscribers.push(
        this.subscribe(key, (newValue, oldValue) =>
          callback({
            key: key as P,
            newValue: newValue as T[P],
            oldValue: oldValue as T[P],
          }),
        ),
      );
    });

    return () => unsubscribers.forEach((unsub) => unsub());
  }

  subscribe<K extends keyof T>(
    key: K,
    callback: (newValue: T[K], oldValue: T[K]) => void,
  ) {
    if (!this.subscribers.has(key)) {
      this.subscribers.set(key, new Set());
    }

    this.subscribers
      .get(key)
      ?.add(callback as (newValue: T[keyof T], oldValue: T[keyof T]) => void);

    return () => {
      this.subscribers
        .get(key)
        ?.delete(
          callback as (newValue: T[keyof T], oldValue: T[keyof T]) => void,
        );
    };
  }

  get<K extends keyof T>(key: K): T[K];
  get(): T;

  get<K extends keyof T>(key?: K): T[K] | T {
    if (key) return this.store.get()[key];
    return this.store.get();
  }
}

interface Binding<T extends JSONValues, P extends keyof T> {
  selector: string;
  updater: (element: Element, newValue: T[P], oldValue: T[P]) => void;
}

type MultipleBindingsRecord<
  T extends JSONValues,
  K extends (keyof T)[] = (keyof T)[],
> = {
  [P in K[number]]?: Binding<T, P>[];
};

export interface DOMBinderRef {
  subscribe: () => void;
  ref: { [K in `data-ref-${number}`]: true };
}

export class DOMBinder<T extends JSONValues> {
  private static __internalRefIndex = 0;

  store: ReactiveStore<T>;

  constructor(storeInit: ReactiveStore<T> | T) {
    if (storeInit instanceof ReactiveStore) {
      this.store = storeInit;
    } else {
      this.store = new ReactiveStore(storeInit);
    }
  }

  ref<K extends keyof T>(
    storeKey: K,
    initiator: (element: Element) => (newValue: T[K], oldValue: T[K]) => void,
  ): DOMBinderRef {
    const index = DOMBinder.__internalRefIndex++;
    const selector = `data-ref-${index}` as const;

    return {
      subscribe: () => {
        const element = document.querySelector(`[${selector}]`);
        if (!element) {
          throw new Error(`Element with selector "${selector}" not found.`);
        }

        return this.store.subscribe(storeKey, initiator(element));
      },
      ref: { [selector]: true },
    };
  }

  bind<K extends keyof T>(
    storeKey: K,
    selector: string,
    updater: (element: Element, newValue: T[K], oldValue: T[K]) => void,
  ) {
    const element = document.querySelector(selector);
    if (!element) {
      throw new Error(`Element with selector "${selector}" not found.`);
    }

    return this.store.subscribe(storeKey, (newValue, oldValue) => {
      updater(element, newValue, oldValue);
    });
  }

  bindMultiple<R extends MultipleBindingsRecord<T>>(config: R) {
    const unsubscribers: (() => void)[] = [];
    Object.entries(config).forEach(([storeKey, bindings]) => {
      (bindings as Binding<T, keyof T>[]).forEach(({ selector, updater }) => {
        unsubscribers.push(this.bind(storeKey as keyof T, selector, updater));
      });
    });
    return () => unsubscribers.forEach((unsub) => unsub());
  }
}
