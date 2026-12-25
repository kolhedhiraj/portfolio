import assert from "node:assert/strict";
import test from "node:test";
import { toHtml } from "buildpilot";
import {
  deserializeBlueprint,
  moveBlueprintElement,
  renderBlueprint,
  serializeBlueprint,
  updateBlueprintElement,
  updateBlueprintTitle,
} from "../src/index.js";

test("renders a prompt-generated blueprint using accessible UI primitives", () => {
  const html = toHtml(() =>
    renderBlueprint({
      title: "Appointment booking",
      elements: [
        { type: "heading", level: 2, text: "Choose a time" },
        { type: "field", id: "email", label: "Email address", inputType: "email" },
        { type: "button", label: "Book appointment" },
      ],
    }),
  );

  assert.match(html, /Appointment booking/);
  assert.match(html, /<label[^>]+for="email"/);
  assert.match(html, /type="email"/);
  assert.match(html, /Book appointment/);
});

test("escapes blueprint text and rejects unsupported elements", () => {
  const html = toHtml(() =>
    renderBlueprint({
      title: "<Unsafe>",
      elements: [{ type: "text", text: "<script>alert(1)</script>" }],
    }),
  );

  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /&lt;script&gt;/);
  assert.throws(
    () => renderBlueprint({ title: "Page", elements: [{ type: "script" }] }),
    /Unsupported blueprint element type/,
  );
});

test("rejects excessive blueprint nesting", () => {
  let node = { type: "text", text: "end" };
  for (let index = 0; index < 7; index += 1) {
    node = { type: "stack", children: [node] };
  }

  assert.throws(
    () => renderBlueprint({ title: "Too deep", elements: [node] }),
    /limited to 100 elements and 5 nested levels/,
  );
});

test("reorders validated top-level blocks without mutating the original blueprint", () => {
  const blueprint = {
    title: "Page",
    elements: [
      { type: "text", text: "First" },
      { type: "button", label: "Second" },
    ],
  };
  const reordered = moveBlueprintElement(blueprint, 0, 1);

  assert.deepEqual(
    reordered.elements.map((element) => element.type),
    ["button", "text"],
  );
  assert.equal(blueprint.elements[0].type, "text");
  assert.throws(
    () => moveBlueprintElement(blueprint, 0, 2),
    /positions are out of range/,
  );
});

test("reorders and edits nested blocks immutably", () => {
  const blueprint = {
    title: "Page",
    elements: [
      {
        type: "stack",
        children: [
          { type: "text", text: "First" },
          { type: "button", label: "Save" },
        ],
      },
    ],
  };
  const reordered = moveBlueprintElement(blueprint, [0, 0], 1);
  const edited = updateBlueprintElement(reordered, [0, 0], {
    label: "Continue",
  });
  const retitled = updateBlueprintTitle(edited, "Updated page");

  assert.equal(retitled.title, "Updated page");
  assert.equal(retitled.elements[0].children[0].label, "Continue");
  assert.equal(blueprint.elements[0].children[0].text, "First");
  assert.throws(
    () => updateBlueprintElement(retitled, [0, 0], { onclick: "run()" }),
    /Unsupported properties/,
  );
  assert.throws(
    () => moveBlueprintElement(blueprint, [0, 0], 2),
    /positions are out of range/,
  );
});

test("round-trips validated blueprint JSON and rejects invalid data", () => {
  const blueprint = {
    title: "Page",
    elements: [
      {
        type: "card",
        title: "Contact",
        children: [{ type: "field", id: "email", label: "Email" }],
      },
    ],
  };
  const serialized = serializeBlueprint(blueprint);

  assert.deepEqual(deserializeBlueprint(serialized), blueprint);
  assert.throws(
    () => deserializeBlueprint('{"title":"Page","elements":[{"type":"script"}]}'),
    /Unsupported blueprint element type/,
  );
  assert.throws(
    () => serializeBlueprint({ title: "Page", elements: [], callback() {} }),
    /JSON data values/,
  );
  assert.throws(
    () =>
      renderBlueprint({
        title: "Page",
        elements: [
          { type: "field", id: "email", label: "Email" },
          { type: "field", id: "email", label: "Confirm email" },
        ],
      }),
    /ids must be unique/,
  );
});
