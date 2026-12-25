import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { auditDependencies, scanProject, scanText, watchProject } from "../src/index.js";

test("reports risky code by line without echoing hard-coded secret values", () => {
  const findings = scanText(
    [
      "const parsed = JSON.parse(input);",
      "eval(input);",
      "element.innerHTML = content;",
      'const apiKey = "secret-value-that-must-not-appear";',
    ].join("\n"),
    { file: "src/app.js" },
  );

  assert.deepEqual(
    findings.map(({ ruleId, line }) => [ruleId, line]),
    [
      ["buildpilot/no-eval", 2],
      ["buildpilot/review-html-injection", 3],
      ["buildpilot/hardcoded-secret", 4],
    ],
  );
  assert.ok(
    findings.every(
      (finding) => !JSON.stringify(finding).includes("secret-value-that-must-not-appear"),
    ),
  );
});

test("uses TypeScript AST checks without matching comments or string contents", () => {
  const source = [
    'const example = "eval(input); element.innerHTML = value";',
    "// eval(untrusted);",
    'const accessToken: string = "token-value-that-must-not-appear";',
    "new Function(source);",
    "element.insertAdjacentHTML('beforeend', content);",
  ].join("\n");
  const findings = scanText(source, { file: "src/widget.tsx" });

  assert.deepEqual(
    findings.map(({ ruleId, line }) => [ruleId, line]),
    [
      ["buildpilot/hardcoded-secret", 3],
      ["buildpilot/no-dynamic-function", 4],
      ["buildpilot/review-html-injection", 5],
    ],
  );
  assert.ok(
    findings.every(
      (finding) => !JSON.stringify(finding).includes("token-value-that-must-not-appear"),
    ),
  );
});

test("reports parser errors so incomplete AST scans are visible", () => {
  const findings = scanText("const = ;", { file: "src/broken.ts" });

  assert.equal(findings.length, 1);
  assert.equal(findings[0].ruleId, "buildpilot/parse-error");
  assert.equal(findings[0].line, 1);
});

test("scans project source locally while skipping dependency folders", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "buildpilot-security-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, "src"));
  await mkdir(join(root, "node_modules", "vendor"), { recursive: true });
  await writeFile(join(root, "src", "app.js"), "eval(input);");
  await writeFile(join(root, "node_modules", "vendor", "bad.js"), "eval(input);");

  const findings = await scanProject({ root });

  assert.equal(findings.length, 1);
  assert.equal(findings[0].file, "src/app.js");
});

test("requires explicit approval before sending dependency data to npm", () => {
  assert.throws(
    () => auditDependencies({ root: process.cwd() }),
    /sends the dependency tree/,
  );
});

test("reruns local source checks when a project file changes", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "buildpilot-security-watch-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const sourceFile = join(root, "app.js");
  await writeFile(sourceFile, "const value = 1;");

  let resolveFinding;
  let rejectFinding;
  const findingPromise = new Promise((resolve, reject) => {
    resolveFinding = resolve;
    rejectFinding = reject;
  });
  const stop = await watchProject({
    root,
    debounceMs: 10,
    onFindings(findings) {
      const finding = findings.find((item) => item.ruleId === "buildpilot/no-eval");
      if (finding) {
        resolveFinding(finding);
      }
    },
    onError: rejectFinding,
  });

  let timeout;
  let finding;
  try {
    await writeFile(sourceFile, "eval(input);");
    finding = await Promise.race([
      findingPromise,
      new Promise((_, reject) => {
        timeout = setTimeout(
          () => reject(new Error("Timed out waiting for the security scan.")),
          3000,
        );
      }),
    ]);
  } finally {
    clearTimeout(timeout);
    stop();
  }

  assert.equal(finding.file, "app.js");
  assert.equal(finding.line, 1);
});
