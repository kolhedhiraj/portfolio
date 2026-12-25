import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  applyFileProposal,
  collectProjectContext,
  createAssistant,
  createFileProposal,
  createOllamaProvider,
  previewFileProposal,
} from "../src/index.js";

test("requires opt-in before sending project context to a provider", async () => {
  let providerCalled = false;
  const assistant = createAssistant({
    provider() {
      providerCalled = true;
    },
  });

  await assert.rejects(
    assistant.review({ task: "Help", root: process.cwd(), files: ["package.json"] }),
    /disabled/,
  );
  assert.equal(providerCalled, false);
});

test("sends only explicitly selected files and sanitized diagnostics", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "buildpilot-assistant-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await writeFile(join(root, "selected.js"), "export const value = 1;");
  await writeFile(join(root, "private.txt"), "do not send");

  let request;
  const assistant = createAssistant({
    enabled: true,
    provider: async (value) => {
      request = value;
      return "Reviewed";
    },
  });

  const result = await assistant.review({
    task: "Explain the selected module",
    root,
    files: ["selected.js"],
    diagnostics: [
      {
        ruleId: "test/rule",
        severity: "warning",
        file: "/Users/person/project/selected.js",
        line: 2,
        message: "This message is intentionally omitted.",
      },
    ],
  });

  assert.equal(result, "Reviewed");
  assert.deepEqual(request, {
    task: "Explain the selected module",
    context: {
      files: [{ path: "selected.js", content: "export const value = 1;" }],
      diagnostics: [
        { ruleId: "test/rule", severity: "warning", file: "selected.js", line: 2 },
      ],
    },
  });
  assert.equal((await readFile(join(root, "private.txt"), "utf8")), "do not send");
});

test("rejects context paths that escape the project root", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "buildpilot-assistant-"));
  t.after(() => rm(root, { recursive: true, force: true }));

  await assert.rejects(
    collectProjectContext({ root, files: ["../outside.js"] }),
    /outside the project/,
  );
});

test("shows an AI file proposal and applies it only after explicit approval", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "buildpilot-proposal-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await writeFile(join(root, "app.js"), "export const value = 1;\n");

  let providerRequest;
  const assistant = createAssistant({
    enabled: true,
    provider: async (request) => {
      providerRequest = request;
      return { proposedContent: "export const value = 2;\n" };
    },
  });
  const proposal = await assistant.proposeChange({
    root,
    file: "app.js",
    task: "Update the exported value",
  });

  assert.deepEqual(providerRequest.context.files, [
    { path: "app.js", content: "export const value = 1;\n" },
  ]);
  assert.match(previewFileProposal(proposal).diff, /-export const value = 1;/);
  assert.match(previewFileProposal(proposal).diff, /\+export const value = 2;/);
  assert.equal(await readFile(join(root, "app.js"), "utf8"), "export const value = 1;\n");
  await assert.rejects(applyFileProposal(proposal), /explicit approved: true/);

  assert.deepEqual(await applyFileProposal(proposal, { approved: true }), {
    file: "app.js",
    status: "applied",
  });
  assert.equal(previewFileProposal(proposal).status, "applied");
  assert.equal(await readFile(join(root, "app.js"), "utf8"), "export const value = 2;\n");
  await assert.rejects(
    applyFileProposal(proposal, { approved: true }),
    /already been applied/,
  );
});

test("rejects stale file proposals and unsafe proposal paths", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "buildpilot-proposal-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const file = join(root, "app.js");
  await writeFile(file, "const original = true;\n");

  const proposal = await createFileProposal({
    root,
    file: "app.js",
    proposedContent: "const updated = true;\n",
  });
  await writeFile(file, "const changed = true;\n");
  await assert.rejects(
    applyFileProposal(proposal, { approved: true }),
    /file changed after review/,
  );
  await assert.rejects(
    createFileProposal({
      root,
      file: "../outside.js",
      proposedContent: "unsafe",
    }),
    /outside the project/,
  );

  await writeFile(file, "const original = true;\n");
  const changingAssistant = createAssistant({
    enabled: true,
    provider: async () => {
      await writeFile(file, "const changed during generation = true;\n");
      return { proposedContent: "const proposed = true;\n" };
    },
  });
  await assert.rejects(
    changingAssistant.proposeChange({
      root,
      file: "app.js",
      task: "Update the module",
    }),
    /changed while the proposal was generated/,
  );
});

test("observes only selected project files after explicit opt-in", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "buildpilot-assistant-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await writeFile(join(root, "selected.js"), "export const value = 1;");
  await writeFile(join(root, "unselected.js"), "private context");

  let providerCalls = 0;
  const assistant = createAssistant({
    enabled: true,
    provider: async ({ context }) => {
      providerCalls += 1;
      return context.files.map(({ content }) => content);
    },
  });
  let resolveSuggestion;
  let rejectSuggestion;
  const suggestionPromise = new Promise((resolve, reject) => {
    resolveSuggestion = resolve;
    rejectSuggestion = reject;
  });
  const stop = await assistant.observe({
    task: "Review recent changes",
    root,
    files: ["selected.js"],
    debounceMs: 10,
    onSuggestion: resolveSuggestion,
    onError: rejectSuggestion,
  });

  let timeout;
  let suggestions;
  try {
    await writeFile(join(root, "selected.js"), "export const value = 2;");
    await writeFile(join(root, "unselected.js"), "changed private context");
    suggestions = await Promise.race([
      suggestionPromise,
      new Promise((_, reject) => {
        timeout = setTimeout(
          () => reject(new Error("Timed out waiting for file observation.")),
          3000,
        );
      }),
    ]);
  } finally {
    clearTimeout(timeout);
    stop();
  }

  assert.deepEqual(suggestions, ["export const value = 2;"]);
  assert.equal(providerCalls, 1);
});

test("connects to a local Ollama chat model and returns its suggestion", async () => {
  let requestUrl;
  let requestBody;
  const provider = createOllamaProvider({
    model: "local-coder",
    fetchImplementation: async (url, options) => {
      requestUrl = String(url);
      requestBody = JSON.parse(options.body);
      assert.equal(options.redirect, "error");
      return {
        ok: true,
        json: async () => ({ message: { content: "Use a guard clause." } }),
      };
    },
  });

  const result = await provider({
    task: "Review this selected file",
    context: { files: [{ path: "src/app.js", content: "export {};" }] },
  });

  assert.equal(requestUrl, "http://127.0.0.1:11434/api/chat");
  assert.equal(requestBody.model, "local-coder");
  assert.equal(requestBody.stream, false);
  assert.equal(result, "Use a guard clause.");
});

test("supports strict JSON output for a local prompt-to-blueprint model", async () => {
  let requestBody;
  const provider = createOllamaProvider({
    model: "local-coder",
    format: "json",
    systemPrompt: "Return one BuildPilot blueprint as JSON.",
    fetchImplementation: async (_url, options) => {
      requestBody = JSON.parse(options.body);
      return {
        ok: true,
        json: async () => ({
          message: {
            content: '{"title":"Welcome","elements":[{"type":"text","text":"Hello"}]}',
          },
        }),
      };
    },
  });

  const result = await provider({ task: "Create a welcome page", context: {} });

  assert.deepEqual(result, {
    title: "Welcome",
    elements: [{ type: "text", text: "Hello" }],
  });
  assert.equal(requestBody.format, "json");
  assert.equal(requestBody.messages[0].content, "Return one BuildPilot blueprint as JSON.");
});

test("does not permit an Ollama provider to send project data to a public host", () => {
  assert.throws(
    () =>
      createOllamaProvider({
        baseUrl: "https://example.com",
        model: "local-coder",
      }),
    /localhost URLs/,
  );
});
