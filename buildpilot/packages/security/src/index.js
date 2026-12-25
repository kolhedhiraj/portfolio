import { execFile } from "node:child_process";
import { watch as watchDirectory } from "node:fs";
import { readdir, readFile, stat } from "node:fs/promises";
import { extname, resolve, relative } from "node:path";
import ts from "typescript";

const sourceExtensions = new Set([
  ".cjs",
  ".cts",
  ".html",
  ".js",
  ".jsx",
  ".json",
  ".mjs",
  ".mts",
  ".ts",
  ".tsx",
]);
const ignoredDirectories = new Set([
  ".git",
  ".next",
  ".turbo",
  "build",
  "coverage",
  "dist",
  "node_modules",
]);
const ignoredFiles = new Set([
  "package-lock.json",
  "pnpm-lock.yaml",
  "yarn.lock",
]);
const rules = [
  {
    id: "buildpilot/no-eval",
    severity: "high",
    pattern: /\beval\s*\(/,
    message: "Dynamic eval() can execute untrusted code.",
    recommendation: "Remove eval() and use explicit data parsing or dispatch.",
  },
  {
    id: "buildpilot/no-dynamic-function",
    severity: "high",
    pattern: /\bnew\s+Function\s*\(/,
    message: "The Function constructor dynamically compiles executable code.",
    recommendation: "Use static functions instead of dynamically compiled code.",
  },
  {
    id: "buildpilot/review-html-injection",
    severity: "medium",
    pattern: /\.innerHTML\s*=|\.insertAdjacentHTML\s*\(/,
    message: "HTML string insertion can create a cross-site scripting vulnerability.",
    recommendation: "Prefer textContent and DOM nodes; sanitize only when HTML is required.",
  },
  {
    id: "buildpilot/hardcoded-secret",
    severity: "high",
    pattern:
      /\b(?:api[_-]?key|access[_-]?token|client[_-]?secret|password)\b\s*[:=]\s*(['"`])([^'"`]{8,})\1/i,
    message: "A value that looks like a hard-coded secret was found.",
    recommendation: "Move secrets to a secret manager or environment configuration.",
  },
];

function scanPlainText(source, file) {
  const findings = [];
  const lines = source.split(/\r?\n/);
  for (const [index, line] of lines.entries()) {
    for (const rule of rules) {
      if (rule.pattern.test(line)) {
        findings.push({
          ruleId: rule.id,
          severity: rule.severity,
          file,
          line: index + 1,
          message: rule.message,
          recommendation: rule.recommendation,
        });
      }
    }
  }
  return findings;
}

function isSecretName(name) {
  return /(?:api[_-]?key|access[_-]?token|client[_-]?secret|password|secret)/i.test(
    name,
  );
}

function propertyName(node) {
  if (ts.isIdentifier(node)) {
    return node.text;
  }
  if (ts.isStringLiteralLike(node)) {
    return node.text;
  }
  return null;
}

function calledName(node) {
  if (ts.isIdentifier(node)) {
    return node.text;
  }
  if (ts.isPropertyAccessExpression(node)) {
    return node.name.text;
  }
  if (
    ts.isElementAccessExpression(node) &&
    node.argumentExpression &&
    ts.isStringLiteralLike(node.argumentExpression)
  ) {
    return node.argumentExpression.text;
  }
  return null;
}

function scanAst(source, file) {
  const extension = extname(file).toLowerCase();
  const scriptKind =
    extension === ".tsx"
      ? ts.ScriptKind.TSX
      : extension === ".jsx"
        ? ts.ScriptKind.JSX
        : [".ts", ".mts", ".cts"].includes(extension)
          ? ts.ScriptKind.TS
          : ts.ScriptKind.JS;
  const sourceFile = ts.createSourceFile(
    file,
    source,
    ts.ScriptTarget.Latest,
    true,
    scriptKind,
  );
  const findings = [];

  function report(ruleId, severity, node, message, recommendation) {
    const position = node.getStart(sourceFile);
    findings.push({
      ruleId,
      severity,
      file,
      line: sourceFile.getLineAndCharacterOfPosition(position).line + 1,
      message,
      recommendation,
    });
  }

  const visit = (node) => {
    if (
      ts.isCallExpression(node) &&
      calledName(node.expression) === "eval"
    ) {
      report(
        "buildpilot/no-eval",
        "high",
        node,
        "Dynamic eval() can execute untrusted code.",
        "Remove eval() and use explicit data parsing or dispatch.",
      );
    }

    if (
      ts.isNewExpression(node) &&
      calledName(node.expression) === "Function"
    ) {
      report(
        "buildpilot/no-dynamic-function",
        "high",
        node,
        "The Function constructor dynamically compiles executable code.",
        "Use static functions instead of dynamically compiled code.",
      );
    }

    if (
      ts.isBinaryExpression(node) &&
      node.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
      ts.isPropertyAccessExpression(node.left) &&
      ["innerHTML", "outerHTML"].includes(node.left.name.text)
    ) {
      report(
        "buildpilot/review-html-injection",
        "medium",
        node,
        "HTML string insertion can create a cross-site scripting vulnerability.",
        "Prefer textContent and DOM nodes; sanitize only when HTML is required.",
      );
    }

    if (
      ts.isCallExpression(node) &&
      calledName(node.expression) === "insertAdjacentHTML"
    ) {
      report(
        "buildpilot/review-html-injection",
        "medium",
        node,
        "HTML string insertion can create a cross-site scripting vulnerability.",
        "Prefer textContent and DOM nodes; sanitize only when HTML is required.",
      );
    }

    let secretName = null;
    let secretValue = null;
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name)) {
      secretName = node.name.text;
      secretValue = node.initializer;
    } else if (ts.isPropertyAssignment(node)) {
      secretName = propertyName(node.name);
      secretValue = node.initializer;
    } else if (
      ts.isBinaryExpression(node) &&
      node.operatorToken.kind === ts.SyntaxKind.EqualsToken
    ) {
      if (ts.isIdentifier(node.left)) {
        secretName = node.left.text;
      } else if (ts.isPropertyAccessExpression(node.left)) {
        secretName = node.left.name.text;
      }
      secretValue = node.right;
    }
    if (
      secretName &&
      isSecretName(secretName) &&
      secretValue &&
      ts.isStringLiteralLike(secretValue) &&
      secretValue.text.trim().length >= 8
    ) {
      report(
        "buildpilot/hardcoded-secret",
        "high",
        node,
        "A value that looks like a hard-coded secret was found.",
        "Move secrets to a secret manager or environment configuration.",
      );
    }

    ts.forEachChild(node, visit);
  };
  visit(sourceFile);

  if (sourceFile.parseDiagnostics.length > 0) {
    const diagnostic = sourceFile.parseDiagnostics[0];
    const position = diagnostic.start ?? 0;
    findings.push({
      ruleId: "buildpilot/parse-error",
      severity: "medium",
      file,
      line: sourceFile.getLineAndCharacterOfPosition(position).line + 1,
      message: "Source could not be fully parsed; some security checks may be incomplete.",
      recommendation: "Fix the syntax error and run the local scan again.",
    });
  }

  findings.sort(
    (left, right) =>
      left.line - right.line || left.ruleId.localeCompare(right.ruleId),
  );
  return findings;
}

function scanText(source, { file = "<input>" } = {}) {
  if (typeof source !== "string") {
    throw new TypeError("scanText() expects source text.");
  }
  if (typeof file !== "string") {
    throw new TypeError("The scan file label must be a string.");
  }

  if ([".cjs", ".js", ".jsx", ".mjs", ".mts", ".cts", ".ts", ".tsx"].includes(
    extname(file).toLowerCase(),
  )) {
    return scanAst(source, file);
  }
  return scanPlainText(source, file);
}

async function listSourceFiles(directory, files) {
  const entries = await readdir(directory, { withFileTypes: true });
  entries.sort((left, right) => left.name.localeCompare(right.name));

  for (const entry of entries) {
    const path = resolve(directory, entry.name);
    if (entry.isDirectory()) {
      if (!ignoredDirectories.has(entry.name)) {
        await listSourceFiles(path, files);
      }
      continue;
    }
    if (
      entry.isFile() &&
      !ignoredFiles.has(entry.name) &&
      (sourceExtensions.has(extname(entry.name)) ||
        entry.name.startsWith(".env"))
    ) {
      files.push(path);
    }
  }
}

async function listProjectDirectories(directory, directories = []) {
  directories.push(directory);
  const entries = await readdir(directory, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.isDirectory() && !ignoredDirectories.has(entry.name)) {
      await listProjectDirectories(resolve(directory, entry.name), directories);
    }
  }
  return directories;
}

async function scanProject({ root, maxFileBytes = 1_000_000 } = {}) {
  if (typeof root !== "string" || root.length === 0) {
    throw new TypeError("scanProject() needs a project root directory.");
  }
  if (!Number.isSafeInteger(maxFileBytes) || maxFileBytes < 1) {
    throw new TypeError("maxFileBytes must be a positive safe integer.");
  }

  const projectRoot = resolve(root);
  if (!(await stat(projectRoot)).isDirectory()) {
    throw new TypeError("The security scan root must be a directory.");
  }

  const files = [];
  await listSourceFiles(projectRoot, files);
  const findings = [];
  for (const file of files) {
    const fileInfo = await stat(file);
    if (fileInfo.size > maxFileBytes) {
      throw new RangeError(
        `Refusing to scan ${relative(projectRoot, file)}: file exceeds maxFileBytes.`,
      );
    }
    const source = await readFile(file, "utf8");
    findings.push(
      ...scanText(source, { file: relative(projectRoot, file) }),
    );
  }
  return findings;
}

async function watchProject({
  root,
  maxFileBytes = 1_000_000,
  debounceMs = 300,
  onFindings,
  onError,
} = {}) {
  if (typeof root !== "string" || root.length === 0) {
    throw new TypeError("watchProject() needs a project root directory.");
  }
  if (typeof onFindings !== "function" || typeof onError !== "function") {
    throw new TypeError("watchProject() needs onFindings and onError callbacks.");
  }
  if (!Number.isSafeInteger(debounceMs) || debounceMs < 0) {
    throw new TypeError("debounceMs must be a non-negative safe integer.");
  }

  const projectRoot = resolve(root);
  if (!(await stat(projectRoot)).isDirectory()) {
    throw new TypeError("The security scan root must be a directory.");
  }

  let stopped = false;
  let running = false;
  let scanQueued = false;
  let timer;
  const watchers = new Map();

  const updateWatchers = async () => {
    const directories = new Set(await listProjectDirectories(projectRoot));
    for (const [directory, watcher] of watchers) {
      if (!directories.has(directory)) {
        watcher.close();
        watchers.delete(directory);
      }
    }
    for (const directory of directories) {
      if (watchers.has(directory)) {
        continue;
      }
      const watcher = watchDirectory(directory, { persistent: false }, () => {
        if (stopped) {
          return;
        }
        clearTimeout(timer);
        timer = setTimeout(() => {
          void refresh();
        }, debounceMs);
      });
      watcher.on("error", onError);
      watchers.set(directory, watcher);
    }
  };

  const refresh = async () => {
    if (stopped) {
      return;
    }
    if (running) {
      scanQueued = true;
      return;
    }
    running = true;
    try {
      await updateWatchers();
      await onFindings(await scanProject({ root: projectRoot, maxFileBytes }));
    } catch (error) {
      onError(error);
    } finally {
      running = false;
      if (scanQueued && !stopped) {
        scanQueued = false;
        void refresh();
      }
    }
  };

  try {
    await updateWatchers();
    await onFindings(await scanProject({ root: projectRoot, maxFileBytes }));
  } catch (error) {
    for (const watcher of watchers.values()) {
      watcher.close();
    }
    throw error;
  }

  return () => {
    if (stopped) {
      return;
    }
    stopped = true;
    clearTimeout(timer);
    for (const watcher of watchers.values()) {
      watcher.close();
    }
    watchers.clear();
  };
}

function auditDependencies({ root, allowNetwork = false } = {}) {
  if (allowNetwork !== true) {
    throw new Error(
      "Dependency auditing sends the dependency tree to the configured npm registry; set allowNetwork: true only with approval.",
    );
  }
  if (typeof root !== "string" || root.length === 0) {
    throw new TypeError("auditDependencies() needs a project root directory.");
  }

  return new Promise((resolveReport, rejectReport) => {
    execFile(
      "npm",
      ["audit", "--json"],
      { cwd: resolve(root), encoding: "utf8", maxBuffer: 10_000_000 },
      (error, stdout, stderr) => {
        if (error && error.code !== 1) {
          rejectReport(
            new Error(`npm audit failed: ${stderr || error.message}`, {
              cause: error,
            }),
          );
          return;
        }
        let report;
        try {
          report = JSON.parse(stdout);
        } catch (parseError) {
          rejectReport(
            new Error(`npm audit returned invalid JSON: ${stderr}`, {
              cause: parseError,
            }),
          );
          return;
        }
        if (report.error) {
          rejectReport(new Error(report.error.summary || "npm audit failed."));
          return;
        }
        resolveReport(report);
      },
    );
  });
}

export { auditDependencies, scanProject, scanText, watchProject };
