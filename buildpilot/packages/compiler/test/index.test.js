import assert from "node:assert/strict";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { Group, view } from "buildpilot";
import { compileAngularTemplate, compileJsx } from "../src/index.js";

function loadCompiledTemplate(code) {
  const executable = code
    .replace(
      'import { Group, view } from "buildpilot";',
      "const { Group, view } = runtime;",
    )
    .replace(
      "export function renderTemplate(context = {})",
      "function renderTemplate(context = {})",
    )
    .replace(
      "export default renderTemplate;",
      "globalThis.renderTemplate = renderTemplate;",
    );
  const sandbox = { runtime: { Group, view } };
  runInNewContext(executable, sandbox);
  return sandbox.renderTemplate;
}

test("compiles JSX and fragments to the independent BuildPilot runtime", async () => {
  const result = await compileJsx(
    'export function Welcome({ name }) { return <><h1>Hello, {name}</h1><button onClick={() => save(name)}>Save</button></>; }',
  );

  assert.match(result.code, /from ["']buildpilot\/jsx-runtime["']/);
  assert.match(result.code, /\bjsx\b/);
  assert.match(result.code, /\bjsxs\b/);
  assert.doesNotMatch(result.code, /react\/jsx-runtime/);
});

test("compiles TSX with source maps when requested", async () => {
  const result = await compileJsx(
    "type Props = { title: string }; export const Title = ({ title }: Props) => <h1>{title}</h1>;",
    { filename: "title.tsx", sourcemap: true },
  );

  assert.match(result.code, /jsx-runtime/);
  assert.match(result.code, /const Title/);
  assert.equal(typeof result.map, "string");
});

test("rejects unsupported source types and malformed input", async () => {
  await assert.rejects(
    compileJsx("<main />", { filename: "component.js" }),
    /supports \.jsx and \.tsx/,
  );
  await assert.rejects(compileJsx("export const ="), /Expected/);
});

test("compiles the documented Angular template subset to BuildPilot views", () => {
  const { code } = compileAngularTemplate(
    '<section class="card"><h1>Hello, {{ user.name }}!</h1><button [disabled]="busy" (click)="save($event)">Save</button><a href="{{ destination }}">Open</a></section>',
  );
  assert.match(code, /from ["']buildpilot["']/);
  assert.doesNotMatch(code, /@angular/);
  const renderTemplate = loadCompiledTemplate(code);
  let receivedEvent;
  const tree = renderTemplate({
    user: { name: "Ada" },
    busy: true,
    destination: "/home",
    save(event) {
      receivedEvent = event;
    },
  });

  assert.equal(tree.type, "section");
  assert.equal(tree.children[0].children[0], "Hello, Ada!");
  assert.equal(tree.children[1].props.disabled, true);
  assert.equal(tree.children[2].props.href, "/home");
  const event = { type: "click" };
  tree.children[1].props.onClick(event);
  assert.equal(receivedEvent, event);
});

test("compiles multiple roots, handles empty and boolean attributes, and rejects unsafe syntax", () => {
  const { code } = compileAngularTemplate('<input title="" disabled><p>Done</p>');
  const tree = loadCompiledTemplate(code)({});

  assert.equal(tree.type, Group);
  assert.equal(tree.children[0].props.title, "");
  assert.equal(tree.children[0].props.disabled, true);
  assert.throws(
    () => compileAngularTemplate('<a href="javascript:alert(1)">bad</a>'),
    /Unsafe URL/,
  );
  assert.throws(
    () => compileAngularTemplate("<button onclick=\"run()\">bad</button>"),
    /Unsafe static attribute/,
  );
  assert.throws(
    () => compileAngularTemplate("<div [title]=\"user.constructor.name\"></div>"),
    /Unsupported Angular template expression/,
  );
  assert.throws(
    () => compileAngularTemplate('<div *ngIf="visible"></div>'),
    /Unsupported Angular template syntax/,
  );
  assert.throws(
    () => compileAngularTemplate("<div></span>"),
    /Unexpected closing tag/,
  );
  assert.throws(
    () => compileAngularTemplate("{{ name }}}}"),
    /Unexpected Angular interpolation closing braces/,
  );
  const urlTemplate = loadCompiledTemplate(
    compileAngularTemplate('<a [href]="url"></a>').code,
  );
  assert.throws(
    () => urlTemplate({ url: "javascript:alert(1)" }),
    /Unsafe URL/,
  );
});
