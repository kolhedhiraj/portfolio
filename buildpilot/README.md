# BuildPilot

BuildPilot is an open-source framework prototype designed to make application
development approachable. Its core is independent: it does not use React or
Angular internally. Optional bridges provide starting points for combining
BuildPilot views with existing React and Angular components.

## Current foundation

- Create reusable UI views with `view` and group children with `Group`.
- Manage reactive values with `signal` and start browser views with `start`.
- Batch related state changes with `batch` so one event produces one render.
- Render views to HTML with `toHtml`.
- Compile JSX/TSX syntax to BuildPilot's own runtime with `@buildpilot/compiler`.
- Navigate browser applications with `@buildpilot/router`.
- Open explicit SQLite connections with `@buildpilot/database`.
- Detect browser device APIs and request access only when called with
  `@buildpilot/device`.
- Mount and clean up an external-framework adapter with `mountBridge`.
- Use the optional `@buildpilot/react-bridge` and
  `@buildpilot/angular-bridge` workspace packages to mount existing components.
- Use accessible starter primitives from `@buildpilot/ui`.
- Generate a safe, schema-based page preview through `@buildpilot/studio`.
- Run local source checks with `@buildpilot/security`.
- Pass explicitly selected project files to an opt-in provider through
  `@buildpilot/assistant`.
- The core has no runtime dependencies. Optional packages have their own
  requirements: the compiler uses esbuild, the security scanner uses the
  TypeScript parser, and the SQLite adapter uses Node.js 22.5+'s built-in
  `node:sqlite` module.

```js
import { signal, start, view } from "buildpilot";

function Counter() {
  const [count, setCount] = signal(0);
  return view("button", { onClick: () => setCount(count + 1) }, `Count: ${count}`);
}

start(Counter, document.querySelector("#app"));
```

## Independent core and framework bridges

BuildPilot uses its own API names: **views** describe UI, **signals** hold
reactive values, and **bridges** provide integration boundaries. The optional `@buildpilot/react-bridge` and `@buildpilot/angular-bridge`
packages let existing components run inside a BuildPilot app without making
the core depend on either framework. This is interoperability at explicit DOM
boundaries, not automatic conversion of React or Angular source code. Each
framework's runtime and setup remain opt-in requirements of its bridge.

For React, pass the installed React element factory and root creator:

```js
import * as React from "react";
import { createRoot } from "react-dom/client";
import { mountBridge } from "buildpilot";
import { createReactBridge } from "@buildpilot/react-bridge";

const stop = mountBridge(
  document.querySelector("#legacy-widget"),
  createReactBridge({ createElement: React.createElement, createRoot }),
  { component: ExistingReactWidget, props: { title: "Hello" } },
);
```

For Angular, provide Angular Elements' custom-element factory and the
application injector. Inputs are assigned as element properties; Angular
outputs are received as DOM events:

```js
import { createCustomElement } from "@angular/elements";
import { mountBridge } from "buildpilot";
import { createAngularBridge } from "@buildpilot/angular-bridge";

const stop = mountBridge(
  document.querySelector("#legacy-panel"),
  createAngularBridge({ createCustomElement, injector }),
  {
    component: ExistingAngularPanel,
    tag: "legacy-panel",
    props: { title: "Hello" },
    events: { saved: (event) => console.log(event.detail) },
  },
);
```

Use separate DOM roots for separate framework views and call each returned
cleanup function when its host view is removed. These adapters are early
integration points and are currently tested with API-compatible test doubles;
test them with the specific framework versions used by your application.

## JSX and TSX compilation

The optional `@buildpilot/compiler` package compiles `.jsx` and `.tsx` files
with esbuild's automatic JSX transform. The generated imports use
`buildpilot/jsx-runtime`; React is not required for JSX syntax. It does not
translate React hooks or APIs. It also compiles a documented, restricted
subset of Angular templates; this does not convert Angular components or
support the full Angular template language.

```js
import { compileJsx } from "@buildpilot/compiler";

const { code, map } = await compileJsx(
  "export const Welcome = ({ name }) => <h1>Hello, {name}</h1>;",
  { filename: "welcome.jsx", sourcemap: true },
);
```

### Angular template subset

`compileAngularTemplate()` generates a JavaScript module whose
`renderTemplate(context)` function returns BuildPilot views. It supports nested
HTML elements, static attributes and text, `{{ value }}` interpolation, simple
property bindings such as `[title]="user.name"`, and event bindings that call a
context method with no argument or `$event`.

```js
import { compileAngularTemplate } from "@buildpilot/compiler";

const { code } = compileAngularTemplate(
  '<button [disabled]="busy" (click)="save($event)">Hello, {{ name }}</button>',
);
```

The expression subset allows context property paths and scalar literals, not
arbitrary JavaScript. Structural directives, pipes, template references,
two-way bindings, and Angular component metadata are not supported. Inline
event-handler attributes, `<script>` elements, and unsafe URL schemes are
rejected.

## SQLite and device APIs

`@buildpilot/database` exposes `openSQLite({ filename })` with parameterized
`query` and `execute` methods. It uses Node.js 22.5+'s built-in `node:sqlite`,
requires no separate database service, and throws an explicit error when that
runtime module is unavailable. Call `checkConnection()` to verify an opened
connection and `close()` when finished.

`@buildpilot/device` can detect browser API availability without requesting
access. `requestDeviceCapability()` and `requestMediaStream()` make explicit
browser permission requests; provide the options or constraints required by
the relevant API. Browser support, secure-context requirements, and user
permission still apply. These helpers do not scan devices or databases in the
background.

## Routing

The optional `@buildpilot/router` package supports static routes, decoded
parameters, query strings, same-origin history navigation, back/forward events,
and not-found views. Mounting a router listens for browser history changes;
call its cleanup function when the application is removed.

```js
import { view } from "buildpilot";
import { createRouter } from "@buildpilot/router";

const router = createRouter({
  routes: [
    {
      path: "/",
      component: () =>
        view(
          "main",
          null,
          view("h1", null, "Home"),
          router.link({ to: "/users/42", children: "Open user" }),
        ),
    },
    {
      path: "/users/:userId",
      component: ({ params }) => view("h1", null, `User ${params.userId}`),
    },
  ],
});

const stopRouting = router.mount(document.querySelector("#app"));
```

The router is client-side only; server rendering, nested route layouts, and
route data loaders are not included yet.

## UI components

The first component set includes buttons, labeled fields with descriptions and
errors, cards, and simple layouts. Import the stylesheet separately:

```js
import { Button, TextField } from "@buildpilot/ui";
import "@buildpilot/ui/styles.css";
```

This is a small accessible starting kit. `@buildpilot/studio` adds a prompt
form, preview, editable properties, and nested sibling reordering by
drag-and-drop or keyboard buttons. Use `serializeBlueprint()` and
`deserializeBlueprint()` to export or validate blueprint JSON. Blocks cannot
yet be moved between different containers.

```js
import { start } from "buildpilot";
import { Studio } from "@buildpilot/studio";
import { createOllamaProvider } from "@buildpilot/assistant";
import "@buildpilot/ui/styles.css";
import "@buildpilot/studio/styles.css";

const generate = createOllamaProvider({
  model: "your-installed-local-model",
  format: "json",
  systemPrompt:
    'Return JSON only: {"title":"Page title","elements":[{"type":"text","text":"Welcome"}]}. Elements can be heading, text, button, field, card, or stack.',
});

start(
  () =>
    Studio({
      generate: (prompt) =>
        generate({ task: prompt, context: { files: [], diagnostics: [] } }),
    }),
  document.querySelector("#app"),
);
```

Install and run Ollama separately, then download a model you choose. BuildPilot
does not bundle model weights. Its local provider accepts localhost only,
requests structured JSON, and returns data that Studio validates. Blueprints
support headings, text, buttons, fields, cards, and stacks; arbitrary HTML and
executable code are not accepted.

## Security checks

`@buildpilot/security` parses JavaScript, JSX, TypeScript, and TSX locally for
selected risky patterns such as dynamic code execution, HTML insertion, and
likely hard-coded secrets. Other text files still use simple text rules.
Findings identify a rule and line but do not include matched secret values;
parse failures are reported. This is an early, limited scanner, not a complete
vulnerability database or comprehensive audit, and it may have false positives
or miss issues.

```js
import { scanProject } from "@buildpilot/security";

const findings = await scanProject({ root: process.cwd() });
```

To scan at startup and again after project files change, start the local
watcher and stop it when the development session ends:

```js
import { watchProject } from "@buildpilot/security";

const stopScanning = await watchProject({
  root: process.cwd(),
  onFindings: (findings) => showSecurityFindings(findings),
  onError: (error) => reportScannerError(error),
});
```

The watcher checks files locally and skips common generated/dependency
directories. Its heuristic rules do not replace a full security review.

Dependency auditing is separate and sends the dependency tree to the
configured npm registry. It is blocked unless the caller explicitly approves
network use:

```js
import { auditDependencies } from "@buildpilot/security";

const report = await auditDependencies({
  root: process.cwd(),
  allowNetwork: true,
});
```

## Opt-in development assistant

The provider-neutral assistant is disabled by default. When enabled, an
explicit `review()` reads only the relative files listed in that request and
sends their contents plus a limited diagnostic summary to the configured
provider. An explicit `proposeChange()` sends one selected file and expects a
JSON object containing its proposed full contents. It returns a diff without
writing the file; inspect it with `previewFileProposal()` and call
`applyFileProposal(proposal, { approved: true })` only after approval. Apply
rejects changed files and paths outside the project. An explicit `observe()`
call can watch only selected files; it does not watch keystrokes or capture
the screen. `createOllamaProvider()` connects only to localhost so a locally
running Ollama model can power reviews without sending project context to a
cloud provider. You install Ollama and choose/download its model separately.

```js
import { createAssistant } from "@buildpilot/assistant";

const assistant = createAssistant({
  enabled: true,
  provider: async ({ task, context }) => myChosenProvider(task, context),
});

const suggestion = await assistant.review({
  task: "Explain this error and suggest a fix",
  root: process.cwd(),
  files: ["src/app.js", "src/app.test.js"],
  diagnostics: [],
});
```

For proposals, configure a provider that returns JSON with a complete
`proposedContent` string. The returned proposal is bound to the file snapshot
used during generation and must be previewed and explicitly approved before
writing.

```js
import {
  applyFileProposal,
  previewFileProposal,
} from "@buildpilot/assistant";

const proposal = await assistant.proposeChange({
  task: "Fix the selected module",
  root: process.cwd(),
  file: "src/app.js",
});
showDiff(previewFileProposal(proposal).diff);
// Call only from a separate, explicit approval action:
// await applyFileProposal(proposal, { approved: true });
```

To enable selected-file observation, call `assistant.observe()` with the same
explicit project context plus `onSuggestion` and `onError` callbacks. Its
returned function stops observation. Other providers may be cloud-hosted, so
the app must disclose and approve that data flow before enabling them.

```js
const stopObserving = await assistant.observe({
  task: "Suggest the next step for this feature",
  root: process.cwd(),
  files: ["src/app.js"],
  onSuggestion: (suggestion) => showSuggestion(suggestion),
  onError: (error) => reportAssistantError(error),
});
```

## Performance

BuildPilot batches synchronous signal changes from one UI event, avoiding
repeated renders for each change in that event. Run
`npm run benchmark --prefix buildpilot` for a local microbenchmark of initial
mounting and updates over 1,000 elements. It uses a synthetic DOM, not a
browser, and is not a React/Angular comparison. The current runtime still
walks the rendered tree on updates, but keyed nodes retain DOM identity when
reordered and unchanged nodes are not recreated. Browser benchmarks and
additional reconciliation optimizations remain future work. Performance
depends on workload, device, and browser—BuildPilot makes no universal speed
guarantee or claim of “no limits.”

## Post-quantum cryptography

`@buildpilot/pqc` is an opt-in Node.js package for ML-KEM shared-secret
establishment (FIPS 203) and ML-DSA digital signatures (FIPS 204), using
Node.js/OpenSSL APIs. It requires Node.js 24.7 or newer; Node documents its
KEM API as a release candidate. This does not secure every application thread,
replace HTTPS/TLS, encrypt data by itself, or provide a “quantum-proof”
guarantee. A KEM shared secret must be used with a reviewed key-derivation and
authenticated-encryption protocol, and signatures require correct identity and
key management. No custom cryptography is implemented here; get a security
review before production use.

```js
import {
  decapsulateAsync,
  encapsulateAsync,
  generateKemKeyPair,
  generateSignatureKeyPair,
  signMessage,
  verifyMessage,
} from "@buildpilot/pqc";

const recipient = await generateKemKeyPair();
const { ciphertext, sharedKey } = await encapsulateAsync(recipient.publicKey);
const recipientSharedKey = await decapsulateAsync(recipient.privateKey, ciphertext);

const signer = await generateSignatureKeyPair();
const message = new TextEncoder().encode("BuildPilot message");
const signature = signMessage(message, signer.privateKey);
const valid = verifyMessage(message, signature, signer.publicKey);
```

## Try the tests

```sh
npm test
npm run benchmark
```

Run `npm install` once from this folder to link the workspace packages before
running the full test suite.
For native ML-KEM/ML-DSA tests use Node.js 24.7 or newer; on older Node versions
those two integration tests are skipped and the package fails clearly if used.

## Planned and under development

The following capabilities are incomplete or planned. Current implementations
are prototypes and do not imply full compatibility or comprehensive coverage:

- **Visual editor:** nested sibling reordering, property editing, and JSON
  export/import are available. Moving blocks between different containers and
  more complete visual editing interactions remain under development.
- **Security analysis:** local AST checks cover selected risky JavaScript and
  TypeScript patterns. Broader analysis, dependency vulnerability coverage,
  and a comprehensive vulnerability database remain under development.
- **AI code actions:** the opt-in assistant can propose and preview a
  single-file change and apply it only after explicit approval. Multi-file
  proposals and a dedicated interactive review experience remain under
  development.
- **Hardware and databases:** browser device APIs and SQLite support exist.
  Node.js hardware adapters and database drivers beyond SQLite are planned.
- **Project tooling and runtime:** a beginner-friendly project generator and a
  Node.js server runtime are planned.
- **UI library:** the current accessible primitives are a starter set; a
  broader component library remains under development.
- **Performance:** browser-based, reproducible benchmarks are planned. Existing
  synthetic-DOM measurements do not establish superiority over React, Angular,
  or other frameworks.

BuildPilot cannot promise universal speed, unlimited capabilities, or
“quantum-proof” security.
