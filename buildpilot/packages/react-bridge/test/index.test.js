import assert from "node:assert/strict";
import test from "node:test";
import { createReactBridge } from "../src/index.js";

test("renders a React component and unmounts its React root once", () => {
  const target = {};
  const component = () => null;
  let renderedElement;
  let unmountCount = 0;
  const bridge = createReactBridge({
    createElement(type, props) {
      return { type, props };
    },
    createRoot(rootElement) {
      assert.equal(rootElement, target);
      return {
        render(element) {
          renderedElement = element;
        },
        unmount() {
          unmountCount += 1;
        },
      };
    },
  });

  const cleanup = bridge.mount(target, {
    component,
    props: { message: "Hello" },
  });

  assert.deepEqual(renderedElement, {
    type: component,
    props: { message: "Hello" },
  });
  cleanup();
  cleanup();
  assert.equal(unmountCount, 1);
});

test("rejects incomplete React runtime adapters", () => {
  assert.throws(
    () => createReactBridge({ createElement() {} }),
    /React\.createElement and react-dom\/client\.createRoot/,
  );
});
