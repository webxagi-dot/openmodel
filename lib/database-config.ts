export type DatabaseProvider = "sqlite" | "postgresql";

type ResolveDatabaseProviderInput = {
  databaseUrl?: string | null;
  explicitProvider?: string | null;
  fallback?: DatabaseProvider;
};

const VALID_DATABASE_PROVIDERS = new Set<DatabaseProvider>(["sqlite", "postgresql"]);
const SQLITE_URL_PREFIXES = ["file:", "sqlite:"];
const POSTGRESQL_URL_PREFIXES = ["postgresql:", "postgres:", "prisma+postgres:", "prisma+postgresql:"];

export function normalizeDatabaseProvider(value?: string | null): DatabaseProvider | null {
  const normalized = value?.trim().toLowerCase();

  if (!normalized) {
    return null;
  }

  if (normalized === "postgres") {
    return "postgresql";
  }

  return VALID_DATABASE_PROVIDERS.has(normalized as DatabaseProvider)
    ? (normalized as DatabaseProvider)
    : null;
}

export function inferDatabaseProviderFromUrl(databaseUrl?: string | null): DatabaseProvider | null {
  const normalized = databaseUrl?.trim().toLowerCase();

  if (!normalized) {
    return null;
  }

  if (SQLITE_URL_PREFIXES.some((prefix) => normalized.startsWith(prefix))) {
    return "sqlite";
  }

  if (POSTGRESQL_URL_PREFIXES.some((prefix) => normalized.startsWith(prefix))) {
    return "postgresql";
  }

  return null;
}

export function resolveDatabaseProvider(input: ResolveDatabaseProviderInput = {}) {
  return (
    normalizeDatabaseProvider(input.explicitProvider)
    || inferDatabaseProviderFromUrl(input.databaseUrl)
    || input.fallback
    || "sqlite"
  );
}

export function getPrismaSchemaPathForProvider(provider: DatabaseProvider) {
  switch (provider) {
    case "postgresql":
      return "prisma/schema.postgresql.prisma";
    case "sqlite":
    default:
      return "prisma/schema.prisma";
  }
}

export function getDefaultDatabaseUrlForProvider(provider: DatabaseProvider) {
  switch (provider) {
    case "postgresql":
      return "postgresql://postgres:postgres@127.0.0.1:5432/open_model_hub";
    case "sqlite":
    default:
      return "file:./prisma/dev.db";
  }
}
