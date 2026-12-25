function createAngularBridge({
  createCustomElement,
  injector,
  customElements = globalThis.customElements,
  document = globalThis.document,
}) {
  if (typeof createCustomElement !== "function" || !injector) {
    throw new TypeError(
      "createAngularBridge() needs Angular's createCustomElement() and an application injector.",
    );
  }
  if (!customElements || typeof customElements.define !== "function") {
    throw new TypeError("The Angular bridge needs a CustomElementRegistry.");
  }
  if (!document || typeof document.createElement !== "function") {
    throw new TypeError("The Angular bridge needs a DOM document.");
  }

  const registeredComponents = new Map();

  return {
    mount(rootElement, { component, tag, props = {}, events = {} } = {}) {
      if (typeof component !== "function") {
        throw new TypeError("The Angular bridge needs an Angular component class.");
      }
      if (typeof tag !== "string" || !/^[a-z][.0-9_a-z-]*-[.0-9_a-z-]+$/.test(tag)) {
        throw new TypeError("Angular bridge tags must be valid custom-element names.");
      }
      if (!props || typeof props !== "object" || Array.isArray(props)) {
        throw new TypeError("Angular component inputs must be an object.");
      }
      if (!events || typeof events !== "object" || Array.isArray(events)) {
        throw new TypeError("Angular component events must be an object.");
      }
      for (const [name, listener] of Object.entries(events)) {
        if (!name || typeof listener !== "function") {
          throw new TypeError(`Angular event handler "${name}" must be a function.`);
        }
      }
      if (!rootElement || typeof rootElement.replaceChildren !== "function") {
        throw new TypeError("The Angular bridge needs a DOM element root.");
      }

      if (!registeredComponents.has(tag)) {
        if (customElements.get(tag)) {
          throw new Error(
            `The custom element "${tag}" is already registered outside this bridge.`,
          );
        }
        customElements.define(
          tag,
          createCustomElement(component, { injector }),
        );
        registeredComponents.set(tag, component);
      } else if (registeredComponents.get(tag) !== component) {
        throw new Error(
          `The custom element "${tag}" is already registered for another Angular component.`,
        );
      }

      const element = document.createElement(tag);
      for (const [name, value] of Object.entries(props)) {
        if (name === "__proto__" || name === "prototype" || name === "constructor") {
          throw new TypeError(`Unsafe Angular input name: ${name}`);
        }
        element[name] = value;
      }
      const listeners = [];
      for (const [name, listener] of Object.entries(events)) {
        element.addEventListener(name, listener);
        listeners.push([name, listener]);
      }
      rootElement.replaceChildren(element);

      let mounted = true;
      return () => {
        if (!mounted) {
          return;
        }
        mounted = false;
        for (const [name, listener] of listeners) {
          element.removeEventListener(name, listener);
        }
        element.remove();
      };
    },
  };
}

export { createAngularBridge };
