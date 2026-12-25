import assert from "node:assert/strict";
import test from "node:test";
import { view } from "buildpilot";
import { createRouter } from "../src/index.js";

class DomNode {
  constructor(tagName = "", text = "") {
    this.tagName = tagName;
    this.textContent = text;
    this.childNodes = [];
    this.attributes = {};
    this.listeners = new Map();
    this.style = {};
    this.parentNode = null;
    this.ownerDocument = null;
    this.nodeType = tagName ? 1 : 3;
  }

  get children() {
    return this.childNodes;
  }

  get nodeValue() {
    return this.nodeType === 3 ? this.textContent : null;
  }

  set nodeValue(value) {
    if (this.nodeType === 3) {
      this.textContent = String(value);
    }
  }

  append(child) {
    this.insertBefore(child, null);
  }

  insertBefore(child, reference) {
    if (child.parentNode) {
      child.parentNode.removeChild(child);
    }
    const index = reference == null ? this.childNodes.length : this.childNodes.indexOf(reference);
    this.childNodes.splice(index, 0, child);
    child.parentNode = this;
    return child;
  }

  removeChild(child) {
    this.childNodes.splice(this.childNodes.indexOf(child), 1);
    child.parentNode = null;
  }

  replaceChildren(...children) {
    for (const child of this.childNodes) {
      child.parentNode = null;
    }
    this.childNodes = [];
    for (const child of children) {
      this.append(child);
    }
  }

  setAttribute(name, value) {
    this.attributes[name] = value;
  }

  removeAttribute(name) {
    delete this.attributes[name];
  }

  addEventListener(name, listener) {
    this.listeners.set(name, listener);
  }

  removeEventListener(name, listener) {
    if (this.listeners.get(name) === listener) {
      this.listeners.delete(name);
    }
  }
}

function createWindow(initialUrl = "https://example.test/") {
  const handlers = new Map();
  const historyCalls = [];
  const location = { href: initialUrl };

  function updateUrl(target) {
    location.href = new URL(target, location.href).href;
  }

  return {
    location,
    historyCalls,
    addEventListener(name, listener) {
      handlers.set(name, listener);
    },
    removeEventListener(name, listener) {
      if (handlers.get(name) === listener) {
        handlers.delete(name);
      }
    },
    dispatchPopState(target) {
      updateUrl(target);
      handlers.get("popstate")?.();
    },
    history: {
      pushState(state, title, target) {
        historyCalls.push({ method: "pushState", state, title, target });
        updateUrl(target);
      },
      replaceState(state, title, target) {
        historyCalls.push({ method: "replaceState", state, title, target });
        updateUrl(target);
      },
    },
  };
}

const Page = ({ params }) => view("p", null, params.userId ?? "home");

test("resolves static routes before params and exposes decoded params and query", () => {
  const windowObject = createWindow("https://example.test/users/new?from=home");
  const router = createRouter({
    windowObject,
    routes: [
      { path: "/users/:userId", component: Page },
      { path: "/users/new", component: Page },
      { path: "/files/*rest", component: Page },
    ],
  });

  assert.equal(router.current.matched, true);
  assert.equal(router.current.path, "/users/new");
  assert.deepEqual(router.current.params, {});
  assert.equal(router.current.searchParams.get("from"), "home");

  const userRoute = router.resolve("/users/hello%20world");
  assert.deepEqual(userRoute.params, { userId: "hello world" });
  assert.equal(userRoute.component, Page);
  assert.deepEqual(router.resolve("/files/a/b.txt").params, { rest: "a/b.txt" });
});

test("navigates with browser history", () => {
  const windowObject = createWindow();
  const router = createRouter({
    windowObject,
    routes: [
      { path: "/", component: Page },
      { path: "/about", component: Page },
    ],
  });

  const route = router.navigate("/about?section=team#people");
  assert.equal(route.path, "/about");
  assert.equal(route.searchParams.get("section"), "team");
  assert.equal(route.hash, "#people");
  assert.equal(windowObject.historyCalls[0].method, "pushState");
  assert.equal(windowObject.location.href, "https://example.test/about?section=team#people");

  router.navigate("/", { replace: true });
  assert.equal(windowObject.historyCalls[1].method, "replaceState");
  assert.equal(router.current.path, "/");
});

test("rejects external navigation, malformed routes, and duplicate sibling paths", () => {
  const router = createRouter({
    windowObject: createWindow(),
    routes: [{ path: "/", component: Page }],
  });

  assert.throws(() => router.navigate("https://outside.test/"), /same-origin/);
  assert.throws(
    () => createRouter({ routes: [{ path: "relative", component: Page }] }),
    /absolute paths/,
  );
  assert.throws(
    () =>
      createRouter({
        routes: [
          { path: "/same", component: Page },
          { path: "/same/", component: Page },
        ],
      }),
    /Duplicate route path/,
  );
});

test("returns a safe not-found route for unmatched paths", () => {
  const windowObject = createWindow("https://example.test/missing");
  const router = createRouter({
    windowObject,
    routes: [{ path: "/", component: Page }],
  });

  assert.equal(router.current.matched, false);
  assert.equal(router.current.component, undefined);
  assert.equal(router.current.path, "/missing");
});

test("mounts route views, responds to popstate, and stops updating after cleanup", () => {
  const windowObject = createWindow();
  const router = createRouter({
    windowObject,
    routes: [
      { path: "/", component: Page },
      { path: "/users/:userId", component: Page },
    ],
  });
  const document = {
    createElement(tagName) {
      const node = new DomNode(tagName);
      node.ownerDocument = document;
      return node;
    },
    createTextNode(text) {
      const node = new DomNode("", text);
      node.ownerDocument = document;
      return node;
    },
  };
  const root = new DomNode("root");
  root.ownerDocument = document;

  const stop = router.mount(root);
  assert.equal(root.children[0].children[0].textContent, "home");

  router.navigate("/users/42");
  assert.equal(root.children[0].children[0].textContent, "42");

  windowObject.dispatchPopState("/");
  assert.equal(root.children[0].children[0].textContent, "home");

  stop();
  windowObject.dispatchPopState("/users/after-stop");
  assert.deepEqual(root.children, []);
  assert.equal(router.current.path, "/");
});

test("creates same-origin links that preserve modified browser clicks", () => {
  const windowObject = createWindow();
  const router = createRouter({
    windowObject,
    routes: [
      { path: "/", component: Page },
      { path: "/about", component: Page },
    ],
  });
  const node = router.link({ to: "/about?from=nav", children: "About" });

  assert.equal(node.props.href, "/about?from=nav");
  let prevented = false;
  node.props.onClick({
    button: 0,
    defaultPrevented: false,
    preventDefault() {
      prevented = true;
    },
  });
  assert.equal(prevented, true);
  assert.equal(router.current.path, "/about");

  prevented = false;
  node.props.onClick({
    button: 0,
    ctrlKey: true,
    defaultPrevented: false,
    preventDefault() {
      prevented = true;
    },
  });
  assert.equal(prevented, false);
  assert.throws(
    () => router.link({ to: "https://outside.test/", children: "External" }),
    /same-origin/,
  );
});
