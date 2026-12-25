import { signal, view } from "buildpilot";
import { Button, Card, Stack, TextField } from "@buildpilot/ui";

const inputTypes = new Set(["email", "number", "password", "search", "tel", "text", "url"]);

function textValue(value, label, maximumLength = 500) {
  if (typeof value !== "string" || value.trim().length === 0 || value.length > maximumLength) {
    throw new TypeError(`${label} must be a non-empty string of at most ${maximumLength} characters.`);
  }
  return value;
}

function renderBlueprintNode(node, depth, count) {
  if (!node || typeof node !== "object" || Array.isArray(node)) {
    throw new TypeError("Each blueprint element must be an object.");
  }
  if (depth > 5 || ++count.value > 100) {
    throw new RangeError("Blueprints are limited to 100 elements and 5 nested levels.");
  }

  switch (node.type) {
    case "heading": {
      const level = node.level ?? 2;
      if (![1, 2, 3].includes(level)) {
        throw new TypeError("Blueprint heading levels must be 1, 2, or 3.");
      }
      return view(`h${level}`, null, textValue(node.text, "Heading text"));
    }
    case "text":
      return view("p", null, textValue(node.text, "Text"));
    case "button":
      return Button({
        variant: node.variant ?? "primary",
        children: textValue(node.label, "Button label", 120),
      });
    case "field": {
      const id = textValue(node.id, "Field id", 80);
      if (!/^[A-Za-z][A-Za-z0-9_-]*$/.test(id)) {
        throw new TypeError("Field ids must use letters, numbers, underscores, or hyphens.");
      }
      if (count.fieldIds.has(id)) {
        throw new TypeError(`Blueprint field ids must be unique: ${id}.`);
      }
      count.fieldIds.add(id);
      const type = node.inputType ?? "text";
      if (!inputTypes.has(type)) {
        throw new TypeError(`Unsupported field input type: ${type}`);
      }
      return TextField({
        id,
        label: textValue(node.label, "Field label", 120),
        type,
        placeholder:
          node.placeholder == null
            ? undefined
            : textValue(node.placeholder, "Field placeholder", 160),
      });
    }
    case "card":
    case "stack": {
      if (!Array.isArray(node.children)) {
        throw new TypeError(`${node.type} elements need a children array.`);
      }
      const children = node.children.map((child) =>
        renderBlueprintNode(child, depth + 1, count),
      );
      if (node.type === "card") {
        return Card({
          title:
            node.title == null
              ? undefined
              : textValue(node.title, "Card title", 120),
          children,
        });
      }
      return Stack({
        direction: node.direction ?? "column",
        gap: node.gap ?? "medium",
        children,
      });
    }
    default:
      throw new TypeError(`Unsupported blueprint element type: ${node.type}`);
  }
}

function renderBlueprint(blueprint) {
  if (!blueprint || typeof blueprint !== "object" || Array.isArray(blueprint)) {
    throw new TypeError("A blueprint must be an object.");
  }
  const title = textValue(blueprint.title, "Blueprint title", 120);
  if (!Array.isArray(blueprint.elements) || blueprint.elements.length > 100) {
    throw new TypeError("A blueprint needs an elements array with at most 100 items.");
  }

  const count = { value: 0, fieldIds: new Set() };
  return view(
    "main",
    { className: "bp-studio__page", "aria-label": `${title} preview` },
    view("h1", { className: "bp-studio__title" }, title),
    ...blueprint.elements.map((element) =>
      renderBlueprintNode(element, 1, count),
    ),
  );
}

const editableProperties = {
  heading: new Set(["level", "text"]),
  text: new Set(["text"]),
  button: new Set(["label", "variant"]),
  field: new Set(["id", "inputType", "label", "placeholder"]),
  card: new Set(["title"]),
  stack: new Set(["direction", "gap"]),
};
const defaultProperties = {
  heading: { level: 2 },
  button: { variant: "primary" },
  field: { inputType: "text" },
  stack: { direction: "column", gap: "medium" },
};

function normalizePath(path) {
  const normalized = Array.isArray(path) ? path : [path];
  if (
    normalized.length === 0 ||
    !normalized.every(
      (index) => Number.isSafeInteger(index) && index >= 0,
    )
  ) {
    throw new TypeError("A block path must contain non-negative integer indexes.");
  }
  return normalized;
}

function nodeAtPath(blueprint, path) {
  let siblings = blueprint.elements;
  let node;
  for (const [depth, index] of path.entries()) {
    if (index >= siblings.length) {
      throw new RangeError("Blueprint block path is out of range.");
    }
    node = siblings[index];
    if (depth < path.length - 1) {
      siblings = node.children;
      if (!Array.isArray(siblings)) {
        throw new TypeError("Only cards and stacks can contain nested blocks.");
      }
    }
  }
  return node;
}

function replaceNodeAtPath(nodes, path, update) {
  const [index, ...remaining] = path;
  if (!Number.isSafeInteger(index) || index < 0 || index >= nodes.length) {
    throw new RangeError("Blueprint block path is out of range.");
  }
  if (remaining.length === 0) {
    return nodes.map((node, position) =>
      position === index ? update(node) : node,
    );
  }

  const node = nodes[index];
  if (!Array.isArray(node.children)) {
    throw new TypeError("Only cards and stacks can contain nested blocks.");
  }
  const children = replaceNodeAtPath(node.children, remaining, update);
  return nodes.map((item, position) =>
    position === index ? { ...item, children } : item,
  );
}

function siblingList(blueprint, parentPath) {
  if (parentPath.length === 0) {
    return blueprint.elements;
  }
  const parent = nodeAtPath(blueprint, parentPath);
  if (!Array.isArray(parent.children)) {
    throw new TypeError("Only cards and stacks can contain nested blocks.");
  }
  return parent.children;
}

function replaceSiblingList(blueprint, parentPath, elements) {
  if (parentPath.length === 0) {
    return { ...blueprint, elements };
  }
  return {
    ...blueprint,
    elements: replaceNodeAtPath(blueprint.elements, parentPath, (parent) => ({
      ...parent,
      children: elements,
    })),
  };
}

function moveBlueprintElement(blueprint, fromPath, toIndex) {
  renderBlueprint(blueprint);
  const path = normalizePath(fromPath);
  const parentPath = path.slice(0, -1);
  const fromIndex = path.at(-1);
  const elements = siblingList(blueprint, parentPath);
  if (
    !Number.isInteger(toIndex) ||
    fromIndex < 0 ||
    fromIndex >= elements.length ||
    toIndex < 0 ||
    toIndex >= elements.length
  ) {
    throw new RangeError("Blueprint block positions are out of range.");
  }

  const reordered = elements.slice();
  const [element] = reordered.splice(fromIndex, 1);
  reordered.splice(toIndex, 0, element);
  const result = replaceSiblingList(blueprint, parentPath, reordered);
  renderBlueprint(result);
  return result;
}

function updateBlueprintElement(blueprint, path, updates) {
  renderBlueprint(blueprint);
  const normalizedPath = normalizePath(path);
  if (!updates || typeof updates !== "object" || Array.isArray(updates)) {
    throw new TypeError("Block updates must be provided as an object.");
  }

  const node = nodeAtPath(blueprint, normalizedPath);
  const allowedProperties = editableProperties[node.type];
  const updateNames = Object.keys(updates);
  if (
    !allowedProperties ||
    updateNames.length === 0 ||
    updateNames.some((name) => !allowedProperties.has(name))
  ) {
    throw new TypeError(`Unsupported properties for ${node.type} block.`);
  }

  const result = {
    ...blueprint,
    elements: replaceNodeAtPath(blueprint.elements, normalizedPath, (current) => ({
      ...current,
      ...updates,
    })),
  };
  renderBlueprint(result);
  return result;
}

function updateBlueprintTitle(blueprint, title) {
  renderBlueprint(blueprint);
  const result = { ...blueprint, title };
  renderBlueprint(result);
  return result;
}

function assertJsonData(value, ancestors = new Set()) {
  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "boolean"
  ) {
    return;
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      throw new TypeError("Blueprint JSON cannot contain non-finite numbers.");
    }
    return;
  }
  if (typeof value !== "object") {
    throw new TypeError("Blueprint JSON can contain only JSON data values.");
  }
  if (ancestors.has(value)) {
    throw new TypeError("Blueprint JSON cannot contain circular references.");
  }
  if (
    !Array.isArray(value) &&
    Object.getPrototypeOf(value) !== Object.prototype &&
    Object.getPrototypeOf(value) !== null
  ) {
    throw new TypeError("Blueprint JSON must use plain objects.");
  }
  if (Object.getOwnPropertySymbols(value).length > 0) {
    throw new TypeError("Blueprint JSON cannot contain symbol properties.");
  }

  ancestors.add(value);
  for (const key of Object.keys(value)) {
    assertJsonData(value[key], ancestors);
  }
  ancestors.delete(value);
}

function serializeBlueprint(blueprint) {
  renderBlueprint(blueprint);
  assertJsonData(blueprint);
  const serialized = JSON.stringify(blueprint, null, 2);
  if (serialized.length > 128_000) {
    throw new RangeError("Blueprint JSON cannot exceed 128,000 characters.");
  }
  return serialized;
}

function deserializeBlueprint(serialized) {
  if (typeof serialized !== "string" || serialized.length > 128_000) {
    throw new TypeError("Blueprint JSON must be a string under 128,000 characters.");
  }
  const blueprint = JSON.parse(serialized);
  renderBlueprint(blueprint);
  assertJsonData(blueprint);
  return blueprint;
}

function Studio({ generate, title = "BuildPilot Studio" }) {
  if (typeof generate !== "function") {
    throw new TypeError("Studio needs a configured prompt-to-blueprint generator.");
  }

  const [loading, setLoading] = signal(false);
  const [blueprint, setBlueprint] = signal(null);
  const [error, setError] = signal("");
  const [drafts, setDrafts] = signal({});

  async function submit(event) {
    event.preventDefault();
    const prompt = event.currentTarget.elements.prompt.value.trim();
    if (!prompt) {
      setError("Describe the application you want to build.");
      return;
    }

    setLoading(true);
    setError("");
    try {
      const result = await generate(prompt);
      renderBlueprint(result);
      setBlueprint(result);
    } catch (generationError) {
      setError(
        generationError instanceof Error
          ? generationError.message
          : "The app blueprint could not be generated.",
      );
    } finally {
      setLoading(false);
    }
  }

  function reorder(fromPath, toIndex) {
    try {
      const nextBlueprint = moveBlueprintElement(blueprint, fromPath, toIndex);
      setError("");
      setDrafts({});
      setBlueprint(nextBlueprint);
    } catch (editError) {
      setError(
        editError instanceof Error
          ? editError.message
          : "The blueprint block could not be moved.",
      );
    }
  }

  function renderEditor() {
    if (!blueprint) {
      return null;
    }

    function commitProperty(path, property, value, options = {}) {
      const draftKey = `${path == null ? "blueprint" : path.join(".")}:${property}`;
      const nextValue =
        options.number === true
          ? Number(value)
          : options.optional === true && value === ""
            ? null
            : value;
      try {
        const nextBlueprint =
          path == null
            ? updateBlueprintTitle(blueprint, nextValue)
            : updateBlueprintElement(blueprint, path, {
                [property]: nextValue,
              });
        const nextDrafts = { ...drafts };
        delete nextDrafts[draftKey];
        setDrafts(nextDrafts);
        setBlueprint(nextBlueprint);
        setError("");
      } catch (editError) {
        setError(
          editError instanceof Error
            ? editError.message
            : "The block property could not be updated.",
        );
      }
    }

    function propertyField(label, path, node, property, options = {}) {
      const draftKey = `${path == null ? "blueprint" : path.join(".")}:${property}`;
      const hasDraft = Object.hasOwn(drafts, draftKey);
      const savedValue =
        path == null
          ? blueprint.title
          : node[property] ?? defaultProperties[node.type]?.[property] ?? "";
      const value = hasDraft ? drafts[draftKey] : String(savedValue);
      const onInput = (event) => {
        setDrafts({
          ...drafts,
          [draftKey]: event.currentTarget.value,
        });
      };
      const control = options.choices
        ? view(
            "select",
            {
              value,
              onChange: (event) =>
                commitProperty(path, property, event.currentTarget.value),
            },
            ...options.choices.map(([choice, title]) =>
              view("option", { value: choice }, title),
            ),
          )
        : options.multiline
          ? view("textarea", {
              value,
              rows: 3,
              onInput,
              onChange: (event) =>
                commitProperty(path, property, event.currentTarget.value, options),
            })
          : view("input", {
              type: options.number ? "number" : "text",
              min: options.number ? 1 : undefined,
              max: options.number ? 3 : undefined,
              value,
              onInput,
              onChange: (event) =>
                commitProperty(path, property, event.currentTarget.value, options),
            });

      return view(
        "label",
        { className: "bp-studio__property" },
        view("span", null, label),
        control,
      );
    }

    function renderProperties(node, path) {
      const fields = [];
      if (node.type === "heading") {
        fields.push(
          propertyField("Heading text", path, node, "text", { multiline: true }),
          propertyField("Heading level", path, node, "level", { number: true }),
        );
      } else if (node.type === "text") {
        fields.push(propertyField("Text", path, node, "text", { multiline: true }));
      } else if (node.type === "button") {
        fields.push(
          propertyField("Button label", path, node, "label"),
          propertyField("Button style", path, node, "variant", {
            choices: [
              ["primary", "Primary"],
              ["secondary", "Secondary"],
              ["danger", "Danger"],
              ["quiet", "Quiet"],
            ],
          }),
        );
      } else if (node.type === "field") {
        fields.push(
          propertyField("Field id", path, node, "id"),
          propertyField("Field label", path, node, "label"),
          propertyField("Input type", path, node, "inputType", {
            choices: [...inputTypes].map((type) => [type, type]),
          }),
          propertyField("Placeholder", path, node, "placeholder", {
            optional: true,
          }),
        );
      } else if (node.type === "card") {
        fields.push(
          propertyField("Card title", path, node, "title", { optional: true }),
        );
      } else if (node.type === "stack") {
        fields.push(
          propertyField("Layout direction", path, node, "direction", {
            choices: [
              ["column", "Vertical"],
              ["row", "Horizontal"],
            ],
          }),
          propertyField("Spacing", path, node, "gap", {
            choices: [
              ["small", "Small"],
              ["medium", "Medium"],
              ["large", "Large"],
            ],
          }),
        );
      }
      return view("div", { className: "bp-studio__properties" }, ...fields);
    }

    function renderBlockList(elements, parentPath, label) {
      return view(
        "ol",
        { className: "bp-studio__blocks", "aria-label": label },
        ...elements.map((element, index) => {
          const path = [...parentPath, index];
          return view(
            "li",
            {
              className: "bp-studio__block",
              draggable: true,
              onDragStart: (event) => {
                event.dataTransfer.setData(
                  "application/x-buildpilot-block-path",
                  path.join("."),
                );
                event.dataTransfer.effectAllowed = "move";
              },
              onDragOver: (event) => event.preventDefault(),
              onDrop: (event) => {
                event.preventDefault();
                const source = event.dataTransfer.getData(
                  "application/x-buildpilot-block-path",
                );
                if (!/^\d+(?:\.\d+)*$/.test(source)) {
                  setError("The dragged block could not be identified.");
                  return;
                }
                const sourcePath = source.split(".").map(Number);
                const sourceParent = sourcePath.slice(0, -1);
                const targetParent = path.slice(0, -1);
                if (
                  sourceParent.length !== targetParent.length ||
                  sourceParent.some((part, position) => part !== targetParent[position])
                ) {
                  setError("Move blocks within the same container.");
                  return;
                }
                reorder(sourcePath, index);
              },
            },
            view(
              "div",
              { className: "bp-studio__block-header" },
              view("strong", null, `${index + 1}. ${element.type}`),
              Button({
                variant: "quiet",
                disabled: index === 0,
                "aria-label": `Move ${element.type} block up`,
                onClick: () => reorder(path, index - 1),
                children: "Move up",
              }),
              Button({
                variant: "quiet",
                disabled: index === elements.length - 1,
                "aria-label": `Move ${element.type} block down`,
                onClick: () => reorder(path, index + 1),
                children: "Move down",
              }),
            ),
            renderProperties(element, path),
            Array.isArray(element.children)
              ? renderBlockList(element.children, path, `Children of ${element.type} block`)
              : null,
          );
        }),
      );
    }

    const serializedBlueprint = serializeBlueprint(blueprint);
    return view(
      "section",
      {
        className: "bp-studio__editor",
        "aria-label": "Edit generated application",
      },
      view("h2", null, "Edit application"),
      view(
        "p",
        null,
        "Edit block properties, reorder siblings by dragging, or use the move buttons.",
      ),
      propertyField("Page title", null, null, "title", { multiline: true }),
      renderBlockList(blueprint.elements, [], "Page blocks"),
      view(
        "label",
        { className: "bp-studio__property" },
        view("span", null, "Blueprint JSON"),
        view("textarea", {
          value: serializedBlueprint,
          rows: 10,
          readOnly: true,
          "aria-label": "Blueprint JSON export",
        }),
      ),
    );
  }

  return view(
    "main",
    { className: "bp-studio" },
    view("header", { className: "bp-studio__header" }, view("h1", null, title)),
    view(
      "form",
      { className: "bp-studio__form", onSubmit: submit },
      view("label", { htmlFor: "bp-studio-prompt" }, "Describe your application"),
      view("textarea", {
        id: "bp-studio-prompt",
        name: "prompt",
        rows: 5,
        required: true,
        placeholder: "For example: a simple appointment booking page",
      }),
      Button(
        {
          type: "submit",
          disabled: loading,
          children: loading ? "Building preview…" : "Build preview",
        },
      ),
      error ? view("p", { role: "alert", className: "bp-studio__error" }, error) : null,
    ),
    blueprint
      ? view(
          "section",
          { className: "bp-studio__result", "aria-label": "Generated preview" },
          renderEditor(),
          view("h2", null, "Preview"),
          renderBlueprint(blueprint),
        )
      : null,
  );
}

export {
  Studio,
  deserializeBlueprint,
  moveBlueprintElement,
  renderBlueprint,
  serializeBlueprint,
  updateBlueprintElement,
  updateBlueprintTitle,
};
