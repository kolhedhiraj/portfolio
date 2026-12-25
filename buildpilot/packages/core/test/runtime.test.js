import assert from "node:assert/strict";
import test from "node:test";
import {
  Group,
  batch,
  mountBridge,
  signal,
  start,
  toHtml,
  view as h,
} from "../src/runtime.js";

class TestNode {
  constructor(text = "") {
    this._textContent = text;
    this.children = [];
    this.attributes = {};
    this.listeners = {};
    this.style = {};
    this.ownerDocument = null;
    this.parentNode = null;
    this.nodeType = 1;
    this.textWriteCount = 0;
  }

  append(child) {
    this.insertBefore(child, null);
  }

  get childNodes() {
    return this.children;
  }

  get firstChild() {
    return this.children[0] ?? null;
  }

  get nextSibling() {
    if (!this.parentNode) {
      return null;
    }
    return this.parentNode.children[this.parentNode.children.indexOf(this) + 1] ?? null;
  }

  get textContent() {
    if (this.nodeType === 3) {
      return this._textContent;
    }
    return this.children.map((child) => child.textContent).join("");
  }

  set textContent(value) {
    this._textContent = String(value);
    this.textWriteCount += 1;
  }

  get nodeValue() {
    return this.nodeType === 3 ? this._textContent : null;
  }

  set nodeValue(value) {
    if (this.nodeType === 3) {
      this.textContent = value;
    }
  }

  insertBefore(child, reference) {
    if (child.nodeType === 11) {
      for (const fragmentChild of [...child.children]) {
        this.insertBefore(fragmentChild, reference);
      }
      return child;
    }
    if (child.parentNode) {
      child.parentNode.removeChild(child);
    }
    const index = reference == null ? this.children.length : this.children.indexOf(reference);
    this.children.splice(index, 0, child);
    child.parentNode = this;
    return child;
  }

  removeChild(child) {
    const index = this.children.indexOf(child);
    if (index === -1) {
      throw new Error("The requested child is not present.");
    }
    this.children.splice(index, 1);
    child.parentNode = null;
    return child;
  }

  replaceChildren(...children) {
    for (const child of this.children) {
      child.parentNode = null;
    }
    this.children = [];
    this.replaceCount = (this.replaceCount ?? 0) + 1;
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
    this.listeners[name] = listener;
  }

  removeEventListener(name, listener) {
    if (this.listeners[name] === listener) {
      delete this.listeners[name];
    }
  }
}

class TestDocument {
  createTextNode(text) {
    const node = new TestNode(text);
    node.nodeType = 3;
    return node;
  }

  createElement(tagName) {
    const element = new TestNode();
    element.tagName = tagName;
    element.ownerDocument = this;
    return element;
  }

  createDocumentFragment() {
    const node = new TestNode();
    node.nodeType = 11;
    return node;
  }
}

test("serializes nested views, groups, and escaped HTML", () => {
  function Greeting({ name }) {
    return h("p", { className: "greeting" }, `Hello, ${name}`);
  }

  const html = toHtml(() =>
    h(
      Group,
      null,
      h(Greeting, { name: "<BuildPilot>" }),
      h("input", { disabled: true, value: "safe & sound" }),
    ),
  );

  assert.equal(
    html,
    '<p class="greeting">Hello, &lt;BuildPilot&gt;</p><input disabled="" value="safe &amp; sound">',
  );
});

test("updates started views when signals change and stops after unmount", () => {
  const document = new TestDocument();
  const root = new TestNode();
  root.ownerDocument = document;

  function Counter() {
    const [count, setCount] = signal(0);
    return h("button", { onClick: () => setCount((value) => value + 1) }, count);
  }

  const unmount = start(Counter, root);
  const firstButton = root.children[0];
  const staleClickHandler = firstButton.listeners.click;
  assert.equal(firstButton.children[0].textContent, "0");

  firstButton.listeners.click();
  assert.equal(root.children[0].children[0].textContent, "1");
  assert.equal(root.children[0], firstButton);
  firstButton.listeners.click();
  assert.equal(root.children[0].children[0].textContent, "2");

  unmount();
  assert.deepEqual(root.children, []);
  staleClickHandler();
  assert.deepEqual(root.children, []);
});

test("batches multiple signal updates from one event into a single render", () => {
  const document = new TestDocument();
  const root = new TestNode();
  root.ownerDocument = document;

  function Pair() {
    const [first, setFirst] = signal(0);
    const [second, setSecond] = signal(0);
    return h(
      "button",
      {
        onClick() {
          setFirst((value) => value + 1);
          setSecond((value) => value + 1);
        },
      },
      `${first}:${second}`,
    );
  }

  start(Pair, root);
  const button = root.children[0];
  const text = button.children[0];
  const initialTextWrites = text.textWriteCount;
  button.listeners.click();

  assert.equal(root.children[0], button);
  assert.equal(text.textContent, "1:1");
  assert.equal(text.textWriteCount, initialTextWrites + 1);
});

test("batches nested manual updates and rejects invalid callbacks", () => {
  const document = new TestDocument();
  const root = new TestNode();
  root.ownerDocument = document;
  let setFirst;
  let setSecond;

  function Pair() {
    const [first, updateFirst] = signal(0);
    const [second, updateSecond] = signal(0);
    setFirst = updateFirst;
    setSecond = updateSecond;
    return h("p", null, `${first}:${second}`);
  }

  start(Pair, root);
  const text = root.children[0].children[0];
  const initialTextWrites = text.textWriteCount;
  batch(() => {
    setFirst(1);
    batch(() => setSecond(1));
  });

  assert.equal(text.textContent, "1:1");
  assert.equal(text.textWriteCount, initialTextWrites + 1);
  assert.throws(() => batch(null), /expects a function/);
});

test("preserves keyed element identity when children reorder and are removed", () => {
  const document = new TestDocument();
  const root = new TestNode();
  root.ownerDocument = document;
  const initialItems = [
    { id: "a", label: "A" },
    { id: "b", label: "B" },
    { id: "c", label: "C" },
  ];

  function List() {
    const [items, updateItems] = signal(initialItems);
    return h(
      "main",
      null,
      h(
        "button",
        {
          onClick: () =>
            updateItems([
              initialItems[2],
              initialItems[0],
            ]),
        },
        "Reorder",
      ),
      h(
        "ul",
        null,
        items.map((item) => h("li", { key: item.id }, item.label)),
      ),
    );
  }

  start(List, root);
  const main = root.children[0];
  const list = main.children[1];
  const originalNodes = new Map(
    list.children.map((item) => [item.textContent, item]),
  );

  main.children[0].listeners.click();

  assert.equal(root.children[0], main);
  assert.equal(main.children[1], list);
  assert.deepEqual(
    list.children.map((item) => item.textContent),
    ["C", "A"],
  );
  assert.equal(list.children[0], originalNodes.get("C"));
  assert.equal(list.children[1], originalNodes.get("A"));
  assert.equal(originalNodes.get("B").parentNode, null);
});

test("rejects duplicate sibling keys before attaching the view", () => {
  const document = new TestDocument();
  const root = new TestNode();
  root.ownerDocument = document;

  assert.throws(
    () =>
      start(
        () =>
          h(
            "ul",
            null,
            h("li", { key: "duplicate" }, "One"),
            h("li", { key: "duplicate" }, "Two"),
          ),
        root,
      ),
    /Duplicate view key: duplicate/,
  );
  assert.deepEqual(root.children, []);
});

test("rejects signals outside view rendering", () => {
  assert.throws(() => signal(0), /only be called while rendering/);
});

test("mounts a framework bridge and disposes it once", () => {
  const root = new TestNode();
  let receivedProps;
  let cleanupCount = 0;

  const unmount = mountBridge(
    root,
    {
      mount(target, props) {
        assert.equal(target, root);
        receivedProps = props;
        return () => {
          cleanupCount += 1;
        };
      },
    },
    { componentName: "ExistingComponent" },
  );

  assert.deepEqual(receivedProps, { componentName: "ExistingComponent" });
  unmount();
  unmount();
  assert.equal(cleanupCount, 1);
});
