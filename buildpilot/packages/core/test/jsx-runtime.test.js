import assert from "node:assert/strict";
import test from "node:test";
import { toHtml } from "../src/runtime.js";
import { Fragment, jsx, jsxs } from "../src/jsx-runtime.js";

test("BuildPilot JSX runtime produces independent component nodes", () => {
  const node = jsxs(
    Fragment,
    {
      children: [
        jsx("h1", { children: "Welcome" }, "heading"),
        jsx("p", { children: "Built with JSX" }),
      ],
    },
    "page",
  );
  const html = toHtml(() => node);

  assert.equal(html, "<h1>Welcome</h1><p>Built with JSX</p>");
});
