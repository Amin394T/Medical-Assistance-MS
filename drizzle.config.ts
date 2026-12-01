import type { Config } from "drizzle-kit";

export default {
  schema: "./db/schemas/*.ts",
  out: "./db/migration",
  dialect: "sqlite",
  dbCredentials: {
    url: process.env.DATABASE_URL || "db/local.db",
  },
} satisfies Config;