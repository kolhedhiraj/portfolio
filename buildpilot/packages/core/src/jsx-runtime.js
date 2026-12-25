import { Group, view } from "./runtime.js";

function jsx(type, props, key) {
  const { children, ...elementProps } = props ?? {};
  if (key !== undefined) {
    elementProps.key = key;
  }
  return view(type, elementProps, children);
}

function jsxDEV(type, props, key) {
  return jsx(type, props, key);
}

export { Group as Fragment, jsx, jsx as jsxs, jsxDEV };
