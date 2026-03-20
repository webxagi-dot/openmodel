import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const currentFile = fileURLToPath(import.meta.url);
const currentDir = path.dirname(currentFile);
const repoRoot = path.resolve(currentDir, "..");
const sqliteSchemaPath = path.join(repoRoot, "prisma", "schema.prisma");
const postgresSchemaPath = path.join(repoRoot, "prisma", "schema.postgresql.prisma");

const sqliteSchema = await readFile(sqliteSchemaPath, "utf8");
const postgresSchema = sqliteSchema
  .replace('output     = "../generated/prisma/sqlite"', 'output     = "../generated/prisma/postgresql"')
  .replace(
    'datasource db {\n  provider = "sqlite"\n}',
    'datasource db {\n  provider = "postgresql"\n}'
  );

if (postgresSchema === sqliteSchema) {
  throw new Error("Unable to derive prisma/schema.postgresql.prisma from prisma/schema.prisma");
}

if (!postgresSchema.includes('output     = "../generated/prisma/postgresql"')) {
  throw new Error("Unable to update PostgreSQL Prisma Client output path");
}

await writeFile(postgresSchemaPath, postgresSchema);
process.stdout.write("synced prisma/schema.postgresql.prisma\n");
