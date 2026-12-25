import { performance } from "node:perf_hooks";
import { signal, start, view } from "../src/runtime.js";

class BenchmarkNode {
  constructor(text = "") {
    this.textContent = text;
    this.children = [];
    this.style = {};
    this.ownerDocument = null;
    this.parentNode = null;
    this.nodeType = 1;
  }

  get childNodes() {
    return this.children;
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
    for (const child of children) {
      this.append(child);
    }
  }

  setAttribute() {}

  removeAttribute() {}

  addEventListener(_name, listener) {
    this.click = listener;
  }

  removeEventListener() {}

  asTextNode() {
    this.nodeType = 3;
    return this;
  }
}

class BenchmarkDocument {
  createTextNode(text) {
    return new BenchmarkNode(text).asTextNode();
  }

  createElement() {
    const element = new BenchmarkNode();
    element.ownerDocument = this;
    return element;
  }

  createDocumentFragment() {
    return new BenchmarkNode();
  }
}

const itemCount = 1_000;
const updateCount = 25;
const document = new BenchmarkDocument();
const root = new BenchmarkNode();
root.ownerDocument = document;

function BenchmarkView() {
  const [revision, setRevision] = signal(0);
  return view(
    "main",
    null,
    view("button", { onClick: () => setRevision((value) => value + 1) }, revision),
    ...Array.from({ length: itemCount }, (_, index) =>
      view("p", { "data-item": index }, `Item ${index}`),
    ),
  );
}

const startTime = performance.now();
const stop = start(BenchmarkView, root);
const initialRenderMs = performance.now() - startTime;
const button = root.children[0].children[0];

const updatesStart = performance.now();
for (let index = 0; index < updateCount; index += 1) {
  button.click();
}
const updatesMs = performance.now() - updatesStart;
stop();

console.log(
  JSON.stringify(
    {
      benchmark: "BuildPilot synthetic-DOM keyed reconciliation",
      node: process.version,
      itemCount,
      updateCount,
      initialRenderMs: Number(initialRenderMs.toFixed(3)),
      averageUpdateMs: Number((updatesMs / updateCount).toFixed(3)),
      note: "Microbenchmark only; not a browser or cross-framework comparison.",
    },
    null,
    2,
  ),
);
