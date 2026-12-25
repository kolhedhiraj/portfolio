import { transform } from "esbuild";
import { compileAngularTemplate } from "./angular-template.js";

const loaders = new Map([
  [".jsx", "jsx"],
  [".tsx", "tsx"],
]);

async function compileJsx(
  source,
  { filename = "component.jsx", target = "es2022", sourcemap = false } = {},
) {
  if (typeof source !== "string") {
    throw new TypeError("compileJsx() expects source text.");
  }
  if (typeof filename !== "string" || filename.length === 0) {
    throw new TypeError("compileJsx() needs a source filename.");
  }
  if (typeof target !== "string" || target.length === 0) {
    throw new TypeError("compileJsx() needs an esbuild target.");
  }
  if (typeof sourcemap !== "boolean") {
    throw new TypeError("The sourcemap option must be a boolean.");
  }

  const extension = filename.slice(filename.lastIndexOf(".")).toLowerCase();
  const loader = loaders.get(extension);
  if (!loader) {
    throw new TypeError("compileJsx() supports .jsx and .tsx files.");
  }

  const result = await transform(source, {
    loader,
    sourcefile: filename,
    target,
    sourcemap,
    jsx: "automatic",
    jsxImportSource: "buildpilot",
  });
  return { code: result.code, map: result.map ?? null };
}

export { compileAngularTemplate, compileJsx };
