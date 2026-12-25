import { signal, start, view } from "buildpilot";

function compilePath(path) {
  if (typeof path !== "string" || !path.startsWith("/") || /[?#]/.test(path)) {
    throw new TypeError("Route paths must be absolute paths without query or hash.");
  }

  const segments = path.split("/").filter(Boolean);
  const compiled = segments.map((segment, index) => {
    if (segment === "*") {
      if (index !== segments.length - 1) {
        throw new TypeError("A wildcard route segment must be last.");
      }
      return { kind: "wildcard", name: "wildcard" };
    }
    if (segment.startsWith("*")) {
      const name = segment.slice(1);
      if (index !== segments.length - 1 || !/^[A-Za-z][A-Za-z0-9_]*$/.test(name)) {
        throw new TypeError("Named wildcard segments must be valid and last.");
      }
      return { kind: "wildcard", name };
    }
    if (segment.startsWith(":")) {
      const name = segment.slice(1);
      if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(name)) {
        throw new TypeError(`Invalid route parameter name: ${segment}`);
      }
      return { kind: "parameter", name };
    }
    return { kind: "static", value: decodeURIComponent(segment) };
  });

  return { path: `/${segments.join("/")}`, segments: compiled };
}

function matchPath(route, pathname) {
  const actual = pathname
    .split("/")
    .filter(Boolean)
    .map((segment) => decodeURIComponent(segment));
  const params = {};
  let index = 0;

  for (const segment of route.segments) {
    if (segment.kind === "wildcard") {
      params[segment.name] = actual.slice(index).join("/");
      index = actual.length;
      break;
    }
    const value = actual[index];
    if (value === undefined) {
      return null;
    }
    if (segment.kind === "static" && segment.value !== value) {
      return null;
    }
    if (segment.kind === "parameter") {
      params[segment.name] = value;
    }
    index += 1;
  }

  return index === actual.length ? params : null;
}

function createRouter({ routes, notFound, windowObject = globalThis.window } = {}) {
  if (!Array.isArray(routes) || routes.length === 0) {
    throw new TypeError("createRouter() needs at least one route.");
  }
  if (notFound != null && typeof notFound !== "function") {
    throw new TypeError("The notFound view must be a function.");
  }

  const routePaths = new Set();
  const compiledRoutes = routes.map((route, order) => {
    if (!route || typeof route !== "object" || typeof route.component !== "function") {
      throw new TypeError("Each route needs a component function.");
    }
    const compiled = compilePath(route.path);
    if (routePaths.has(compiled.path)) {
      throw new TypeError(`Duplicate route path: ${compiled.path}`);
    }
    routePaths.add(compiled.path);
    const staticCount = compiled.segments.filter(
      (segment) => segment.kind === "static",
    ).length;
    const wildcard = compiled.segments.some(
      (segment) => segment.kind === "wildcard",
    );
    return { ...compiled, component: route.component, order, staticCount, wildcard };
  });

  compiledRoutes.sort(
    (left, right) =>
      right.staticCount - left.staticCount ||
      Number(left.wildcard) - Number(right.wildcard) ||
      right.segments.length - left.segments.length ||
      left.order - right.order,
  );

  const listeners = new Set();
  let current = null;

  function getLocationUrl(target) {
    if (typeof target !== "string") {
      throw new TypeError("Navigation targets must be strings.");
    }
    if (!windowObject?.location?.href) {
      throw new Error("This router needs a browser-like location to resolve URLs.");
    }
    const url = new URL(target, windowObject.location.href);
    const currentUrl = new URL(windowObject.location.href);
    if (url.origin !== currentUrl.origin) {
      throw new TypeError("BuildPilot client-side navigation must stay same-origin.");
    }
    return url;
  }

  function resolve(target) {
    const url = getLocationUrl(target);
    for (const route of compiledRoutes) {
      const params = matchPath(route, url.pathname);
      if (params) {
        return {
          path: url.pathname,
          params,
          searchParams: new URLSearchParams(url.searchParams),
          hash: url.hash,
          component: route.component,
          matched: true,
        };
      }
    }
    return {
      path: url.pathname,
      params: {},
      searchParams: new URLSearchParams(url.searchParams),
      hash: url.hash,
      component: notFound,
      matched: false,
    };
  }

  function notify() {
    for (const listener of listeners) {
      listener(current);
    }
  }

  function navigate(target, { replace = false } = {}) {
    const url = getLocationUrl(target);
    const route = resolve(url.href);
    const nextLocation = `${url.pathname}${url.search}${url.hash}`;
    if (replace) {
      windowObject.history.replaceState(null, "", nextLocation);
    } else {
      windowObject.history.pushState(null, "", nextLocation);
    }
    current = route;
    notify();
    return current;
  }

  function mount(root) {
    if (!windowObject?.addEventListener || !windowObject?.history) {
      throw new Error("Mounting the router requires browser history and events.");
    }

    current = resolve(windowObject.location.href);
    let setRoute;
    function RouterRoot() {
      const [route, updateRoute] = signal(current);
      setRoute = updateRoute;
      if (!route?.component) {
        return view("main", { role: "status" }, "Page not found");
      }
      return view(route.component, {
        params: route.params,
        searchParams: route.searchParams,
        hash: route.hash,
      });
    }

    const stopView = start(RouterRoot, root);
    const update = (route) => setRoute(route);
    const onPopState = () => {
      current = resolve(windowObject.location.href);
      notify();
    };
    listeners.add(update);
    windowObject.addEventListener("popstate", onPopState);

    let mounted = true;
    return () => {
      if (!mounted) {
        return;
      }
      mounted = false;
      listeners.delete(update);
      windowObject.removeEventListener("popstate", onPopState);
      stopView();
    };
  }

  function link({ to, children, ...props } = {}) {
    const url = getLocationUrl(to);
    const href = `${url.pathname}${url.search}${url.hash}`;
    const originalClick = props.onClick;
    if (originalClick != null && typeof originalClick !== "function") {
      throw new TypeError("Router link onClick must be a function.");
    }

    return view(
      "a",
      {
        ...props,
        href,
        onClick(event) {
          originalClick?.(event);
          if (
            event.defaultPrevented ||
            event.button !== 0 ||
            event.metaKey ||
            event.ctrlKey ||
            event.shiftKey ||
            event.altKey ||
            props.target === "_blank" ||
            (props.download != null && props.download !== false)
          ) {
            return;
          }
          event.preventDefault();
          navigate(href);
        },
      },
      children,
    );
  }

  if (windowObject?.location?.href) {
    current = resolve(windowObject.location.href);
  }

  return {
    get current() {
      return current;
    },
    link,
    mount,
    navigate,
    resolve,
  };
}

export { createRouter };
