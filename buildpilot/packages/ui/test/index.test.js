import assert from "node:assert/strict";
import test from "node:test";
import { toHtml } from "buildpilot";
import { Button, Card, Stack, TextField } from "../src/index.js";

test("renders accessible, labeled fields with descriptions and errors", () => {
  const html = toHtml(() =>
    TextField({
      id: "email",
      label: "Email address",
      description: "We will not share your address.",
      error: "Enter a valid email address.",
      type: "email",
      required: true,
    }),
  );

  assert.match(html, /<label[^>]+for="email"/);
  assert.match(html, /id="email"[^>]+aria-describedby="email-description email-error"/);
  assert.match(html, /aria-invalid="true"/);
  assert.match(html, /role="alert"/);
});

test("renders button and layout primitives with explicit variants", () => {
  const html = toHtml(() =>
    Card({
      title: "Welcome",
      children: Stack({
        direction: "row",
        children: Button({ variant: "secondary", children: "Continue" }),
      }),
    }),
  );

  assert.match(html, /<section class="bp-card"><h2 class="bp-card__title">Welcome/);
  assert.match(html, /bp-stack--row/);
  assert.match(html, /bp-button--secondary/);
  assert.match(html, /type="button"/);
});

test("rejects missing accessible labels and unknown UI variants", () => {
  assert.throws(() => TextField({ id: "field" }), /visible label/);
  assert.throws(() => Button({ variant: "unknown" }), /Unsupported button variant/);
});
