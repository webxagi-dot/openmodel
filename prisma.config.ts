import "dotenv/config";

import { defineConfig } from "prisma/config";

import {
  getDefaultDatabaseUrlForProvider,
  getPrismaSchemaPathForProvider,
  resolveDatabaseProvider
} from "./lib/database-config";

const databaseProvider = resolveDatabaseProvider({
  explicitProvider: process.env.OMH_DATABASE_PROVIDER,
  databaseUrl: process.env.DATABASE_URL ?? process.env.DIRECT_URL
});

const datasourceUrl = databaseProvider === "postgresql"
  ? (process.env.DIRECT_URL ?? process.env.DATABASE_URL ?? getDefaultDatabaseUrlForProvider(databaseProvider))
  : (process.env.DATABASE_URL ?? getDefaultDatabaseUrlForProvider(databaseProvider));

const shadowDatabaseUrl = process.env.SHADOW_DATABASE_URL?.trim() || undefined;

export default defineConfig({
  schema: getPrismaSchemaPathForProvider(databaseProvider),
  migrations: {
    path: databaseProvider === "postgresql" ? "prisma/migrations-postgresql" : "prisma/migrations"
  },
  datasource: {
    url: datasourceUrl,
    ...(shadowDatabaseUrl ? { shadowDatabaseUrl } : {})
  }
});
