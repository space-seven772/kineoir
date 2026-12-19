import { t } from "elysia";

// t.UnionEnum injects `default: values[0]`, which would silently fill omitted optional fields
// (e.g. listing only drafts, or resetting status to draft on PATCH). Strip it.
export function optionalEnum<const T extends readonly [string, ...string[]]>(
  values: T,
) {
  const base = t.UnionEnum(values);
  const { default: _, ...schema } = base;
  return t.Optional(schema as typeof base);
}

export const tagName = t.String({ minLength: 1, maxLength: 30 });
