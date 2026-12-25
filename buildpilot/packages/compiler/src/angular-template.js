const voidElements = new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "param",
  "source",
  "track",
  "wbr",
]);

const blockedElements = new Set(["script"]);
const booleanAttributes = new Set([
  "allowfullscreen",
  "async",
  "autofocus",
  "autoplay",
  "checked",
  "controls",
  "default",
  "defer",
  "disabled",
  "formnovalidate",
  "hidden",
  "inert",
  "ismap",
  "itemscope",
  "loop",
  "multiple",
  "muted",
  "nomodule",
  "novalidate",
  "open",
  "playsinline",
  "readonly",
  "required",
  "reversed",
  "selected",
]);
const dangerousContextProperties = new Set([
  "__proto__",
  "constructor",
  "prototype",
]);
const urlProperties = new Set([
  "action",
  "formaction",
  "href",
  "poster",
  "src",
  "xlink:href",
]);

function readBindingExpression(expression) {
  const source = expression.trim();
  if (source === "true" || source === "false" || source === "null") {
    return source;
  }
  if (/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(source)) {
    return source;
  }
  if (source.startsWith('"') || source.startsWith("'")) {
    return JSON.stringify(parseStringLiteral(source));
  }

  const parts = source.split(/\.|\?\./);
  if (
    parts.length > 0 &&
    parts.every((part) => /^[A-Za-z_$][\w$]*$/.test(part)) &&
    !parts.some((part) => dangerousContextProperties.has(part))
  ) {
    return parts.reduce(
      (path, part) => `${path}?.[${JSON.stringify(part)}]`,
      "context",
    );
  }
  throw new SyntaxError(
    `Unsupported Angular template expression: ${source || "(empty)"}.`,
  );
}

function parseStringLiteral(source) {
  const quote = source[0];
  if (source.length < 2 || source.at(-1) !== quote) {
    throw new SyntaxError("Unterminated string literal in template binding.");
  }

  let value = "";
  for (let index = 1; index < source.length - 1; index += 1) {
    const character = source[index];
    if (character !== "\\") {
      if (character === quote || character === "\n" || character === "\r") {
        throw new SyntaxError("Invalid string literal in template binding.");
      }
      value += character;
      continue;
    }

    index += 1;
    const escaped = source[index];
    const simpleEscapes = {
      "\\": "\\",
      "'": "'",
      '"': '"',
      b: "\b",
      f: "\f",
      n: "\n",
      r: "\r",
      t: "\t",
      v: "\v",
    };
    if (Object.hasOwn(simpleEscapes, escaped)) {
      value += simpleEscapes[escaped];
      continue;
    }
    if (escaped === "u") {
      const codePoint = source.slice(index + 1, index + 5);
      if (!/^[0-9A-Fa-f]{4}$/.test(codePoint)) {
        throw new SyntaxError("Invalid Unicode escape in template binding.");
      }
      value += String.fromCharCode(Number.parseInt(codePoint, 16));
      index += 4;
      continue;
    }
    throw new SyntaxError(`Unsupported escape sequence: \\${escaped}.`);
  }
  return value;
}

function compileValue(source) {
  const parts = [];
  let cursor = 0;

  while (cursor < source.length) {
    const start = source.indexOf("{{", cursor);
    const strayClose = source.indexOf("}}", cursor);
    if (start === -1) {
      if (strayClose !== -1) {
        throw new SyntaxError("Unexpected Angular interpolation closing braces.");
      }
      parts.push(JSON.stringify(source.slice(cursor)));
      break;
    }
    if (strayClose !== -1 && strayClose < start) {
      throw new SyntaxError("Unexpected Angular interpolation closing braces.");
    }

    if (start > cursor) {
      parts.push(JSON.stringify(source.slice(cursor, start)));
    }
    const end = source.indexOf("}}", start + 2);
    if (end === -1) {
      throw new SyntaxError("Unclosed Angular interpolation.");
    }
    parts.push(`__bpText(${readBindingExpression(source.slice(start + 2, end))})`);
    cursor = end + 2;
  }

  if (source.includes("}}") && !source.includes("{{")) {
    throw new SyntaxError("Unexpected Angular interpolation closing braces.");
  }
  if (parts.length === 0) {
    return JSON.stringify(source);
  }
  if (parts.length === 1) {
    return parts[0];
  }
  return `(${parts.join(" + ")})`;
}

function decodeEntities(source) {
  const entities = {
    amp: "&",
    apos: "'",
    gt: ">",
    lt: "<",
    nbsp: "\u00a0",
    quot: '"',
  };
  return source.replace(
    /&(#x[0-9a-fA-F]+|#\d+|amp|apos|gt|lt|nbsp|quot);/g,
    (entity, name) => {
      if (name.startsWith("#x")) {
        return String.fromCodePoint(Number.parseInt(name.slice(2), 16));
      }
      if (name.startsWith("#")) {
        return String.fromCodePoint(Number.parseInt(name.slice(1), 10));
      }
      return entities[name];
    },
  );
}

function assertSafeUrl(value, attributeName) {
  if (!urlProperties.has(attributeName.toLowerCase())) {
    return;
  }
  const normalized = value
    .trim()
    .replace(/[\u0000-\u0020\u007f]+/g, "");
  if (/^(?:javascript|vbscript|data):/i.test(normalized)) {
    throw new SyntaxError(`Unsafe URL in template attribute: ${attributeName}.`);
  }
}

function parseTemplate(source) {
  let cursor = 0;

  function skipWhitespace() {
    while (/\s/.test(source[cursor] ?? "")) {
      cursor += 1;
    }
  }

  function readName(pattern, description) {
    const match = pattern.exec(source.slice(cursor));
    if (!match) {
      throw new SyntaxError(`Expected ${description} at template offset ${cursor}.`);
    }
    cursor += match[0].length;
    return match[0];
  }

  function parseAttributeValue() {
    const quote = source[cursor];
    if (quote === '"' || quote === "'") {
      cursor += 1;
      const start = cursor;
      while (cursor < source.length && source[cursor] !== quote) {
        cursor += 1;
      }
      if (cursor === source.length) {
        throw new SyntaxError("Unterminated quoted attribute value.");
      }
      const value = source.slice(start, cursor);
      cursor += 1;
      return decodeEntities(value);
    }

    const start = cursor;
    while (
      cursor < source.length &&
      !/\s/.test(source[cursor]) &&
      source[cursor] !== ">" &&
      !(source[cursor] === "/" && source[cursor + 1] === ">")
    ) {
      cursor += 1;
    }
    return decodeEntities(source.slice(start, cursor));
  }

  function parseAttributes() {
    const attributes = [];
    const names = new Set();
    let selfClosing = false;

    while (cursor < source.length) {
      skipWhitespace();
      if (source.startsWith("/>", cursor)) {
        cursor += 2;
        selfClosing = true;
        break;
      }
      if (source[cursor] === ">") {
        cursor += 1;
        break;
      }
      if (cursor >= source.length) {
        throw new SyntaxError("Unterminated opening tag.");
      }
      if (source[cursor] === "*" || source[cursor] === "#" || source[cursor] === "@") {
        const unsupported = source.slice(cursor).split(/[\s=/>]/, 1)[0];
        throw new SyntaxError(
          `Unsupported Angular template syntax: ${unsupported}.`,
        );
      }

      const name = readName(
        /^(?:\[[^\]\s]+\]|\([^)\s]+\)|[A-Za-z_:][A-Za-z0-9:._-]*)/,
        "an attribute name",
      );
      if (names.has(name)) {
        throw new SyntaxError(`Duplicate template attribute: ${name}.`);
      }
      names.add(name);
      skipWhitespace();
      let value = "";
      let hasValue = false;
      if (source[cursor] === "=") {
        hasValue = true;
        cursor += 1;
        skipWhitespace();
        value = parseAttributeValue();
      }
      attributes.push({ name, value, hasValue });
    }

    if (cursor >= source.length && source.at(-1) !== ">") {
      throw new SyntaxError("Unterminated opening tag.");
    }
    return { attributes, selfClosing };
  }

  function parseElement() {
    cursor += 1;
    const name = readName(/^[A-Za-z][A-Za-z0-9:-]*/, "an element name");
    const lowerName = name.toLowerCase();
    if (blockedElements.has(lowerName)) {
      throw new SyntaxError(`The <${lowerName}> element is not allowed.`);
    }

    const { attributes, selfClosing } = parseAttributes();
    const children =
      selfClosing || voidElements.has(lowerName) ? [] : parseNodes(lowerName);
    return { kind: "element", name, attributes, children };
  }

  function parseNodes(parentName = null) {
    const nodes = [];
    while (cursor < source.length) {
      if (source.startsWith("</", cursor)) {
        cursor += 2;
        const name = readName(/^[A-Za-z][A-Za-z0-9:-]*/, "a closing tag name");
        skipWhitespace();
        if (source[cursor] !== ">") {
          throw new SyntaxError("Malformed closing tag.");
        }
        cursor += 1;
        if (!parentName || name.toLowerCase() !== parentName) {
          throw new SyntaxError(`Unexpected closing tag: </${name}>.`);
        }
        return nodes;
      }
      if (source.startsWith("<!--", cursor)) {
        const end = source.indexOf("-->", cursor + 4);
        if (end === -1) {
          throw new SyntaxError("Unclosed HTML comment.");
        }
        cursor = end + 3;
        continue;
      }
      if (source[cursor] === "<") {
        nodes.push(parseElement());
        continue;
      }

      const start = cursor;
      while (cursor < source.length && source[cursor] !== "<") {
        cursor += 1;
      }
      nodes.push({ kind: "text", value: decodeEntities(source.slice(start, cursor)) });
    }

    if (parentName) {
      throw new SyntaxError(`Unclosed template element: <${parentName}>.`);
    }
    return nodes;
  }

  const nodes = parseNodes();
  return nodes;
}

function compileEvent(attributeName, expression) {
  const eventName = attributeName.slice(1, -1);
  if (!/^[A-Za-z][A-Za-z0-9]*$/.test(eventName)) {
    throw new SyntaxError(`Unsupported Angular event binding: ${attributeName}.`);
  }

  const match =
    /^\s*([A-Za-z_$][\w$]*(?:(?:\.|\?\.)[A-Za-z_$][\w$]*)*)\s*\(\s*(\$event)?\s*\)\s*$/.exec(
      expression,
    );
  if (!match) {
    throw new SyntaxError(
      `Event bindings must call a context method with no argument or $event: ${expression}.`,
    );
  }
  const method = readBindingExpression(match[1]);
  if (method === "true" || method === "false" || method === "null") {
    throw new SyntaxError("Event bindings must call a context method.");
  }
  const argument = match[2] ? "event" : "";
  return {
    name: `on${eventName[0].toUpperCase()}${eventName.slice(1)}`,
    value: `(event) => ${method}?.(${argument})`,
  };
}

function compileAttributes(attributes) {
  const properties = [];
  const names = new Set();

  for (const { name, value, hasValue } of attributes) {
    let propertyName;
    let propertyValue;
    if (name.startsWith("[") && name.endsWith("]")) {
      propertyName = name.slice(1, -1);
      if (!/^[A-Za-z_:][A-Za-z0-9:._-]*$/.test(propertyName)) {
        throw new SyntaxError(`Unsupported property binding: ${name}.`);
      }
      if (/^on/i.test(propertyName) || propertyName.toLowerCase() === "srcdoc") {
        throw new SyntaxError(`Unsafe property binding: ${propertyName}.`);
      }
      propertyValue = readBindingExpression(value);
      if (urlProperties.has(propertyName.toLowerCase())) {
        propertyValue = `__bpSafeUrl(${propertyValue})`;
      }
    } else if (name.startsWith("(") && name.endsWith(")")) {
      const event = compileEvent(name, value);
      propertyName = event.name;
      propertyValue = event.value;
    } else {
      if (!/^[A-Za-z_:][A-Za-z0-9:._-]*$/.test(name)) {
        throw new SyntaxError(`Unsupported Angular template syntax: ${name}.`);
      }
      if (/^on/i.test(name) || name.toLowerCase() === "srcdoc") {
        throw new SyntaxError(`Unsafe static attribute: ${name}.`);
      }
      propertyName = name;
      assertSafeUrl(value, propertyName);
      propertyValue =
        !hasValue && booleanAttributes.has(propertyName.toLowerCase())
          ? "true"
          : compileValue(value);
      if (urlProperties.has(propertyName.toLowerCase())) {
        propertyValue = `__bpSafeUrl(${propertyValue})`;
      }
    }

    const canonicalName = propertyName.toLowerCase();
    if (names.has(canonicalName)) {
      throw new SyntaxError(`Duplicate template property: ${propertyName}.`);
    }
    names.add(canonicalName);
    properties.push(`${JSON.stringify(propertyName)}: ${propertyValue}`);
  }

  return properties.length === 0 ? "null" : `{ ${properties.join(", ")} }`;
}

function emitNode(node) {
  if (node.kind === "text") {
    return compileValue(node.value);
  }
  const properties = compileAttributes(node.attributes);
  const children = node.children.map(emitNode);
  return `view(${JSON.stringify(node.name)}, ${properties}${children.length ? `, ${children.join(", ")}` : ""})`;
}

function compileAngularTemplate(source) {
  if (typeof source !== "string") {
    throw new TypeError("compileAngularTemplate() expects template text.");
  }

  const nodes = parseTemplate(source);
  const children = nodes.map(emitNode);
  const root =
    children.length === 1
      ? children[0]
      : `view(Group, null${children.length ? `, ${children.join(", ")}` : ""})`;
  const code = [
    'import { Group, view } from "buildpilot";',
    "const __bpText = (value) => value == null ? \"\" : String(value);",
    "const __bpSafeUrl = (value) => {",
    "  if (value == null) return value;",
    "  const normalized = String(value).trim().replace(/[\\u0000-\\u0020\\u007f]+/g, \"\");",
    "  if (/^(?:javascript|vbscript|data):/i.test(normalized)) {",
    '    throw new TypeError("Unsafe URL in Angular template binding.");',
    "  }",
    "  return value;",
    "};",
    "export function renderTemplate(context = {}) {",
    '  if (context == null || typeof context !== "object") {',
    '    throw new TypeError("Template context must be an object.");',
    "  }",
    `  return ${root};`,
    "}",
    "export default renderTemplate;",
    "",
  ].join("\n");
  return { code, map: null };
}

export { compileAngularTemplate };
