import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd(), process.env.NODE_ENV !== "production");

const sqlite = new Database(process.env.DATABASE_URL || "db/local.db");
export const db = drizzle(sqlite);