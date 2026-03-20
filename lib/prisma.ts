import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient as PostgresPrismaClient } from "@/generated/prisma/postgresql";
import { PrismaClient as SqlitePrismaClient } from "@/generated/prisma/sqlite";

import { resolveDatabaseProvider } from "@/lib/database-config";

const databaseUrl = process.env.DATABASE_URL ?? "file:./prisma/dev.db";
const databaseProvider = resolveDatabaseProvider({
  explicitProvider: process.env.OMH_DATABASE_PROVIDER,
  databaseUrl
});
const log: Array<"error" | "warn"> = process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"];

type AppPrismaClient = SqlitePrismaClient;

function createPrismaClient(): AppPrismaClient {
  switch (databaseProvider) {
    case "sqlite":
      return new SqlitePrismaClient({
        adapter: new PrismaBetterSqlite3({ url: databaseUrl }),
        log
      });
    case "postgresql":
      return new PostgresPrismaClient({
        adapter: new PrismaPg({ connectionString: databaseUrl }),
        log
      }) as unknown as AppPrismaClient;
    default:
      throw new Error(`Unsupported database provider: ${databaseProvider}`);
  }
}

declare global {
  var prisma: AppPrismaClient | undefined;
}

export const prisma = global.prisma || createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  global.prisma = prisma;
}
