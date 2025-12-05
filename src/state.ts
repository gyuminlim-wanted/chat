import { useSyncExternalStore } from "react";

type AnyObject = Record<PropertyKey, any>;

const createObserver = () => {
  const listeners = new Set<() => void>();

  return {
    subscribe: (listener: () => void) => {
      listeners.add(listener);

      return () => listeners.delete(listener);
    },
    notify: () => {
      listeners.forEach((listener) => listener());
    },
  };
};

type Store<T extends AnyObject> = T & {
  subscribe: (listener: () => void) => () => void;
};

export const createStore = <T extends AnyObject>(initialState: T): Store<T> => {
  const { subscribe, notify } = createObserver();

  const proxy = new Proxy<T>(initialState, {
    get(target, prop) {
      return Reflect.get(target, prop);
    },
    set(target, prop, value) {
      Reflect.set(target, prop, value);
      notify();
      return true;
    },
  });

  return Object.assign(proxy, { subscribe });
};

export const useStore = <T extends AnyObject, U = T>(
  state: Store<T>,
  selector: (state: T) => U = (state) => state
): U => {
  return useSyncExternalStore(
    state.subscribe,
    () => selector(state),
    () => selector(state)
  );
};
