import "server-only";

import { unstable_cache } from "next/cache";

const DEFAULT_PUBLIC_DATA_REVALIDATE_SECONDS = 60;

function unique(values: string[]) {
  return Array.from(new Set(values.filter(Boolean)));
}

function stableSerialize(value: unknown): string {
  if (value === undefined) {
    return "undefined";
  }

  if (value === null || typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return JSON.stringify(value);
  }

  if (value instanceof Date) {
    return JSON.stringify(value.toISOString());
  }

  if (Array.isArray(value)) {
    return `[${value.map((item) => stableSerialize(item)).join(",")}]`;
  }

  if (typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, entry]) => entry !== undefined)
      .sort(([left], [right]) => left.localeCompare(right));

    return `{${entries.map(([key, entry]) => `${JSON.stringify(key)}:${stableSerialize(entry)}`).join(",")}}`;
  }

  return JSON.stringify(String(value));
}

export async function cachePublicData<T>(input: {
  scope: string;
  params?: unknown;
  tags: string[];
  revalidate?: number;
  load: () => Promise<T>;
}) {
  return unstable_cache(input.load, [input.scope, stableSerialize(input.params)], {
    tags: unique(input.tags),
    revalidate: input.revalidate ?? DEFAULT_PUBLIC_DATA_REVALIDATE_SECONDS
  })();
}
