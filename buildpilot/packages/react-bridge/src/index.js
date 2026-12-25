function createReactBridge({ createElement, createRoot }) {
  if (typeof createElement !== "function" || typeof createRoot !== "function") {
    throw new TypeError(
      "createReactBridge() needs React.createElement and react-dom/client.createRoot.",
    );
  }

  return {
    mount(rootElement, { component, props = {} } = {}) {
      if (component == null) {
        throw new TypeError("The React bridge needs a React component.");
      }
      if (!props || typeof props !== "object" || Array.isArray(props)) {
        throw new TypeError("React component props must be an object.");
      }

      const root = createRoot(rootElement);
      root.render(createElement(component, props));
      let mounted = true;
      return () => {
        if (!mounted) {
          return;
        }
        mounted = false;
        root.unmount();
      };
    },
  };
}

export { createReactBridge };
