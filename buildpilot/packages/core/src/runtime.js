const Group = Symbol("BuildPilot.Group");
const voidElements = new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "param",
  "source",
  "track",
  "wbr",
]);
const booleanAttributes = new Set([
  "allowfullscreen",
  "async",
  "autofocus",
  "autoplay",
  "checked",
  "controls",
  "disabled",
  "hidden",
  "multiple",
  "muted",
  "required",
  "selected",
]);
const eventHandlers = new WeakMap();

let activeInstance;
let batchDepth = 0;
const pendingRenders = new Set();

function flushRenders() {
  let firstError;
  while (pendingRenders.size > 0) {
    const instances = [...pendingRenders];
    pendingRenders.clear();
    for (const instance of instances) {
      try {
        instance.render?.();
      } catch (error) {
        firstError ??= error;
      }
    }
  }
  if (firstError) {
    throw firstError;
  }
}

function batch(callback) {
  if (typeof callback !== "function") {
    throw new TypeError("batch() expects a function.");
  }

  batchDepth += 1;
  try {
    return callback();
  } finally {
    batchDepth -= 1;
    if (batchDepth === 0) {
      flushRenders();
    }
  }
}

function scheduleRender(instance) {
  if (batchDepth > 0) {
    pendingRenders.add(instance);
  } else {
    instance.render?.();
  }
}

function flatten(children, result = []) {
  for (const child of children) {
    if (Array.isArray(child)) {
      flatten(child, result);
    } else {
      result.push(child);
    }
  }
  return result;
}

function withInstance(instance, callback) {
  const previousInstance = activeInstance;
  activeInstance = instance;
  try {
    return callback();
  } finally {
    activeInstance = previousInstance;
  }
}

function createRenderInstance(component, root = null) {
  return {
    component,
    hooks: [],
    hookIndex: 0,
    root,
    render: null,
  };
}

function view(type, props, ...children) {
  if (
    type !== Group &&
    typeof type !== "function" &&
    (typeof type !== "string" || !/^[A-Za-z][A-Za-z0-9:-]*$/.test(type))
  ) {
    throw new TypeError("BuildPilot elements need a valid HTML tag or component.");
  }

  const { children: propChildren, ...elementProps } = props ?? {};
  return {
    type,
    props: elementProps,
    children: flatten(children.length > 0 ? children : [propChildren]),
  };
}

function signal(initialValue) {
  if (!activeInstance) {
    throw new Error("signal() can only be called while rendering a view.");
  }

  const instance = activeInstance;
  const index = instance.hookIndex++;
  if (index === instance.hooks.length) {
    instance.hooks.push(
      typeof initialValue === "function" ? initialValue() : initialValue,
    );
  }

  const setState = (nextValue) => {
    const value =
      typeof nextValue === "function"
        ? nextValue(instance.hooks[index])
        : nextValue;
    if (Object.is(value, instance.hooks[index])) {
      return;
    }
    instance.hooks[index] = value;
    scheduleRender(instance);
  };

  return [instance.hooks[index], setState];
}

function resolveComponent(node) {
  if (Array.isArray(node)) {
    return node.map(resolveComponent);
  }
  if (!node || typeof node !== "object") {
    return node;
  }
  if (node.type === Group) {
    return { ...node, children: node.children.map(resolveComponent) };
  }
  if (typeof node.type === "function") {
    return resolveComponent(
      node.type({ ...node.props, children: node.children }),
    );
  }
  return { ...node, children: node.children.map(resolveComponent) };
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function renderAttributes(props) {
  let attributes = "";
  for (const [rawName, value] of Object.entries(props)) {
    if (
      value == null ||
      rawName === "key" ||
      rawName === "ref" ||
      rawName === "children" ||
      /^on/i.test(rawName)
    ) {
      continue;
    }

    const name =
      rawName === "className" ? "class" : rawName === "htmlFor" ? "for" : rawName;
    if (!/^[A-Za-z_:][A-Za-z0-9:._-]*$/.test(name)) {
      throw new TypeError(`Invalid HTML attribute name: ${name}`);
    }
    if (name === "style" && typeof value === "object") {
      throw new TypeError("Object styles are not supported by toHtml().");
    }
    if (booleanAttributes.has(name.toLowerCase())) {
      if (value) {
        attributes += ` ${name}=""`;
      }
      continue;
    }
    if (typeof value === "boolean") {
      continue;
    }
    attributes += ` ${name}="${escapeHtml(value)}"`;
  }
  return attributes;
}

function renderNodeToString(node) {
  if (node == null || typeof node === "boolean") {
    return "";
  }
  if (Array.isArray(node)) {
    return node.map(renderNodeToString).join("");
  }
  if (typeof node === "string" || typeof node === "number") {
    return escapeHtml(node);
  }
  if (typeof node !== "object" || !("type" in node)) {
    throw new TypeError("BuildPilot components must return elements or text.");
  }
  if (node.type === Group) {
    return node.children.map(renderNodeToString).join("");
  }

  const attributes = renderAttributes(node.props);
  if (voidElements.has(node.type.toLowerCase())) {
    return `<${node.type}${attributes}>`;
  }
  const content = node.children.map(renderNodeToString).join("");
  return `<${node.type}${attributes}>${content}</${node.type}>`;
}

function flattenDomChildren(children, result = []) {
  for (const child of children) {
    if (Array.isArray(child)) {
      flattenDomChildren(child, result);
    } else if (child?.type === Group) {
      flattenDomChildren(child.children, result);
    } else {
      result.push(child);
    }
  }
  return result;
}

function propName(rawName) {
  return rawName === "className" ? "class" : rawName === "htmlFor" ? "for" : rawName;
}

function eventName(rawName) {
  if (/^on[A-Z]/.test(rawName)) {
    return rawName.slice(2).toLowerCase();
  }
  if (/^on/i.test(rawName)) {
    throw new TypeError("Use camel-cased event props such as onClick.");
  }
  return null;
}

function removeDomProp(element, rawName, oldValue) {
  const name = eventName(rawName);
  if (name) {
    const listeners = eventHandlers.get(element);
    const listener = listeners?.get(name);
    if (listener) {
      element.removeEventListener(name, listener);
      listeners.delete(name);
    }
    return;
  }

  if (rawName === "style" && oldValue && typeof oldValue === "object") {
    for (const property of Object.keys(oldValue)) {
      element.style[property] = "";
    }
    return;
  }

  const attribute = propName(rawName);
  if (!/^[A-Za-z_:][A-Za-z0-9:._-]*$/.test(attribute)) {
    throw new TypeError(`Invalid HTML attribute name: ${attribute}`);
  }
  element.removeAttribute(attribute);
  if (attribute === "value" || attribute === "checked" || attribute === "selected") {
    element[attribute] = attribute === "value" ? "" : false;
  }
}

function setDomProp(element, rawName, value, oldValue) {
  if (rawName === "key" || rawName === "ref" || rawName === "children") {
    return;
  }

  const name = eventName(rawName);
  if (name) {
    if (value == null) {
      removeDomProp(element, rawName, oldValue);
      return;
    }
    if (typeof value !== "function") {
      throw new TypeError(`${rawName} must be a function.`);
    }
    const listeners = eventHandlers.get(element) ?? new Map();
    const previousListener = listeners.get(name);
    if (previousListener) {
      element.removeEventListener(name, previousListener);
    }
    const listener = (event) => batch(() => value(event));
    element.addEventListener(name, listener);
    listeners.set(name, listener);
    eventHandlers.set(element, listeners);
    return;
  }

  if (value == null) {
    removeDomProp(element, rawName, oldValue);
    return;
  }
  if (rawName === "style" && typeof value === "object") {
    if (oldValue && typeof oldValue === "object") {
      for (const property of Object.keys(oldValue)) {
        if (!(property in value)) {
          element.style[property] = "";
        }
      }
    }
    Object.assign(element.style, value);
    return;
  }

  const attribute = propName(rawName);
  if (!/^[A-Za-z_:][A-Za-z0-9:._-]*$/.test(attribute)) {
    throw new TypeError(`Invalid HTML attribute name: ${attribute}`);
  }
  if (booleanAttributes.has(attribute.toLowerCase())) {
    element[attribute] = Boolean(value);
    if (value) {
      element.setAttribute(attribute, "");
    } else {
      element.removeAttribute(attribute);
    }
    return;
  }
  if (typeof value === "boolean") {
    element.removeAttribute(attribute);
    return;
  }

  element.setAttribute(attribute, String(value));
  if (attribute === "value") {
    element.value = String(value);
  }
}

function updateDomProps(element, oldProps, nextProps) {
  for (const [rawName, oldValue] of Object.entries(oldProps)) {
    if (
      rawName !== "key" &&
      rawName !== "ref" &&
      rawName !== "children" &&
      !(rawName in nextProps)
    ) {
      removeDomProp(element, rawName, oldValue);
    }
  }
  for (const [rawName, value] of Object.entries(nextProps)) {
    if (
      rawName !== "key" &&
      rawName !== "ref" &&
      rawName !== "children" &&
      !Object.is(value, oldProps[rawName])
    ) {
      setDomProp(element, rawName, value, oldProps[rawName]);
    }
  }

  if (oldProps.ref !== nextProps.ref) {
    if (typeof oldProps.ref === "function") {
      oldProps.ref(null);
    }
    if (typeof nextProps.ref === "function") {
      nextProps.ref(element);
    }
  }
}

function nodeKey(node) {
  if (!node || typeof node !== "object" || !("type" in node)) {
    return null;
  }
  const key = node.props.key;
  if (key == null) {
    return null;
  }
  if (typeof key !== "string" && typeof key !== "number") {
    throw new TypeError("View keys must be strings or numbers.");
  }
  return String(key);
}

function canReuseNode(previous, next) {
  const previousIsText =
    previous.node == null ||
    typeof previous.node === "boolean" ||
    typeof previous.node === "string" ||
    typeof previous.node === "number";
  const nextIsText =
    next == null ||
    typeof next === "boolean" ||
    typeof next === "string" ||
    typeof next === "number";
  if (previousIsText || nextIsText) {
    return previousIsText && nextIsText;
  }
  return previous.node.type === next.type && nodeKey(previous.node) === nodeKey(next);
}

function disposeRecord(record) {
  const { node, dom, children } = record;
  if (node && typeof node === "object" && typeof node.props.ref === "function") {
    node.props.ref(null);
  }
  const listeners = eventHandlers.get(dom);
  if (listeners) {
    for (const [name, listener] of listeners) {
      dom.removeEventListener(name, listener);
    }
    eventHandlers.delete(dom);
  }
  for (const child of children) {
    disposeRecord(child);
  }
}

function createNodeRecord(node, document) {
  if (node == null || typeof node === "boolean") {
    return {
      node,
      dom: document.createTextNode(""),
      children: [],
    };
  }
  if (typeof node === "string" || typeof node === "number") {
    return {
      node,
      dom: document.createTextNode(String(node)),
      children: [],
    };
  }
  if (typeof node !== "object" || typeof node.type !== "string") {
    throw new TypeError("BuildPilot components must return elements or text.");
  }

  const dom = document.createElement(node.type);
  updateDomProps(dom, {}, node.props);
  const record = { node, dom, children: [] };
  record.children = patchChildren(dom, [], node.children, document);
  return record;
}

function patchNode(previous, next, document) {
  if (!previous || !canReuseNode(previous, next)) {
    return createNodeRecord(next, document);
  }

  if (
    next == null ||
    typeof next === "boolean" ||
    typeof next === "string" ||
    typeof next === "number"
  ) {
    const text = next == null || typeof next === "boolean" ? "" : String(next);
    if (previous.dom.nodeValue !== text) {
      previous.dom.nodeValue = text;
    }
    return { node: next, dom: previous.dom, children: [] };
  }

  updateDomProps(previous.dom, previous.node.props, next.props);
  const record = { node: next, dom: previous.dom, children: [] };
  record.children = patchChildren(
    record.dom,
    previous.children,
    next.children,
    document,
  );
  return record;
}

function patchChildren(parent, previousChildren, nextChildren, document) {
  const nextNodes = flattenDomChildren(nextChildren);
  const keyedPrevious = new Map();
  const unkeyedPrevious = [];
  for (const previous of previousChildren) {
    const key = nodeKey(previous.node);
    if (key == null) {
      unkeyedPrevious.push(previous);
    } else {
      keyedPrevious.set(key, previous);
    }
  }

  const seenKeys = new Set();
  for (const node of nextNodes) {
    const key = nodeKey(node);
    if (key != null) {
      if (seenKeys.has(key)) {
        throw new TypeError(`Duplicate view key: ${key}`);
      }
      seenKeys.add(key);
    }
  }

  let unkeyedIndex = 0;
  const nextRecords = nextNodes.map((node) => {
    const key = nodeKey(node);
    const previous =
      key == null
        ? unkeyedPrevious[unkeyedIndex++]
        : keyedPrevious.get(key);
    return patchNode(previous, node, document);
  });

  const retainedNodes = new Set(nextRecords.map((record) => record.dom));
  for (const previous of previousChildren) {
    if (retainedNodes.has(previous.dom)) {
      continue;
    }
    if (previous.dom.parentNode === parent) {
      parent.removeChild(previous.dom);
    }
    disposeRecord(previous);
  }

  for (let index = 0; index < nextRecords.length; index += 1) {
    const dom = nextRecords[index].dom;
    const current = parent.childNodes[index] ?? null;
    if (current !== dom) {
      parent.insertBefore(dom, current);
    }
  }
  return nextRecords;
}

function renderWithInstance(instance, callback) {
  instance.hookIndex = 0;
  return withInstance(instance, callback);
}

function toHtml(component) {
  if (typeof component !== "function") {
    throw new TypeError("toHtml() expects a view function.");
  }

  const instance = createRenderInstance(component);
  return renderWithInstance(instance, () =>
    renderNodeToString(resolveComponent(component())),
  );
}

function start(component, root) {
  if (typeof component !== "function") {
    throw new TypeError("start() expects a view function.");
  }
  if (!root || typeof root.replaceChildren !== "function") {
    throw new TypeError("start() expects a DOM element as its root.");
  }

  const instance = createRenderInstance(component, root);
  instance.children = [];
  root.replaceChildren();
  instance.render = () => {
    const tree = renderWithInstance(instance, () =>
      resolveComponent(component()),
    );
    instance.children = patchChildren(
      root,
      instance.children,
      [tree],
      root.ownerDocument,
    );
  };
  instance.render();

  return () => {
    if (!instance.render) {
      return;
    }
    instance.render = null;
    for (const child of instance.children) {
      disposeRecord(child);
    }
    instance.children = [];
    root.replaceChildren();
  };
}

function mountBridge(root, bridge, props = {}) {
  if (!root || typeof root.replaceChildren !== "function") {
    throw new TypeError("mountBridge() expects a DOM element as its root.");
  }
  if (!bridge || typeof bridge.mount !== "function") {
    throw new TypeError("A BuildPilot bridge must provide a mount() function.");
  }

  const dispose = bridge.mount(root, props);
  if (typeof dispose !== "function") {
    throw new TypeError("A BuildPilot bridge mount() must return a cleanup function.");
  }

  let mounted = true;
  return () => {
    if (!mounted) {
      return;
    }
    mounted = false;
    dispose();
  };
}

export { Group, batch, mountBridge, signal, start, toHtml, view };
