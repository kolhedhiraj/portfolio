import { view } from "buildpilot";

const buttonVariants = new Set(["primary", "secondary", "danger", "quiet"]);
const stackGaps = new Set(["small", "medium", "large"]);

function Button({
  variant = "primary",
  type = "button",
  className = "",
  children,
  ...props
}) {
  if (!buttonVariants.has(variant)) {
    throw new TypeError(`Unsupported button variant: ${variant}`);
  }

  return view(
    "button",
    {
      ...props,
      type,
      className: ["bp-button", `bp-button--${variant}`, className]
        .filter(Boolean)
        .join(" "),
    },
    children,
  );
}

function TextField({
  id,
  label,
  description,
  error,
  className = "",
  "aria-describedby": describedBy,
  ...inputProps
}) {
  if (typeof id !== "string" || id.length === 0) {
    throw new TypeError("TextField needs a non-empty id.");
  }
  if (typeof label !== "string" || label.length === 0) {
    throw new TypeError("TextField needs a visible label.");
  }

  const descriptionId = description ? `${id}-description` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const helpIds = [describedBy, descriptionId, errorId].filter(Boolean);

  return view(
    "div",
    { className: ["bp-field", className].filter(Boolean).join(" ") },
    view("label", { className: "bp-field__label", htmlFor: id }, label),
    view("input", {
      ...inputProps,
      id,
      className: "bp-field__input",
      "aria-describedby": helpIds.length > 0 ? helpIds.join(" ") : undefined,
      "aria-invalid": error ? "true" : undefined,
    }),
    description
      ? view("p", { className: "bp-field__description", id: descriptionId }, description)
      : null,
    error
      ? view(
          "p",
          { className: "bp-field__error", id: errorId, role: "alert" },
          error,
        )
      : null,
  );
}

function Card({ title, className = "", children, ...props }) {
  return view(
    "section",
    { ...props, className: ["bp-card", className].filter(Boolean).join(" ") },
    title ? view("h2", { className: "bp-card__title" }, title) : null,
    children,
  );
}

function Stack({ direction = "column", gap = "medium", className = "", children }) {
  if (direction !== "row" && direction !== "column") {
    throw new TypeError('Stack direction must be "row" or "column".');
  }
  if (!stackGaps.has(gap)) {
    throw new TypeError(`Unsupported stack gap: ${gap}`);
  }

  return view(
    "div",
    {
      className: [
        "bp-stack",
        `bp-stack--${direction}`,
        `bp-stack--gap-${gap}`,
        className,
      ]
        .filter(Boolean)
        .join(" "),
    },
    children,
  );
}

export { Button, Card, Stack, TextField };
