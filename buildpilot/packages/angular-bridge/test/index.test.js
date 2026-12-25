import assert from "node:assert/strict";
import test from "node:test";
import { createAngularBridge } from "../src/index.js";

class ElementStub {
  constructor(tag) {
    this.tagName = tag;
    this.listeners = new Map();
    this.removed = false;
  }

  addEventListener(name, listener) {
    this.listeners.set(name, listener);
  }

  removeEventListener(name, listener) {
    if (this.listeners.get(name) === listener) {
      this.listeners.delete(name);
    }
  }

  remove() {
    this.removed = true;
  }
}

test("registers and mounts an Angular custom element with inputs and events", () => {
  const component = class ExistingAngularComponent {};
  const injector = {};
  const registry = new Map();
  const createdElements = [];
  const root = {
    replaceChildren(element) {
      this.child = element;
    },
  };
  const bridge = createAngularBridge({
    createCustomElement(receivedComponent, options) {
      assert.equal(receivedComponent, component);
      assert.deepEqual(options, { injector });
      return class AngularElement {};
    },
    injector,
    customElements: {
      define(name, constructor) {
        registry.set(name, constructor);
      },
      get(name) {
        return registry.get(name);
      },
    },
    document: {
      createElement(tag) {
        const element = new ElementStub(tag);
        createdElements.push(element);
        return element;
      },
    },
  });
  const onSaved = () => {};

  const cleanup = bridge.mount(root, {
    component,
    tag: "profile-card",
    props: { title: "Profile" },
    events: { saved: onSaved },
  });

  const [element] = createdElements;
  assert.equal(root.child, element);
  assert.equal(element.title, "Profile");
  assert.equal(element.listeners.get("saved"), onSaved);
  assert.ok(registry.has("profile-card"));

  cleanup();
  cleanup();
  assert.equal(element.removed, true);
  assert.equal(element.listeners.size, 0);
});

test("rejects invalid custom element names", () => {
  const bridge = createAngularBridge({
    createCustomElement() {
      return class AngularElement {};
    },
    injector: {},
    customElements: {
      define() {},
      get() {},
    },
    document: {
      createElement() {
        return new ElementStub("invalid");
      },
    },
  });

  assert.throws(
    () =>
      bridge.mount({ replaceChildren() {} }, {
        component: class Component {},
        tag: "invalid",
      }),
    /valid custom-element names/,
  );
});
