import { readFileSync } from "node:fs";
import type { TypeOrmModuleOptions } from "@nestjs/typeorm";
import { IndexedOffer } from "../modules/marketplace/entities/indexed-offer.entity";
import { MarketActivity } from "../modules/marketplace/entities/market-activity.entity";
import { usesPostgres } from "./column-types";
import { CreateIndexedOffers1710000000000 } from "./migrations/1710000000000-create-indexed-offers";
import { CreateMarketActivity1710000000001 } from "./migrations/1710000000001-create-market-activity";
import { CreatePostgresSchema1720000000000 } from "./migrations/postgres/1720000000000-create-postgres-schema";

const entities = [IndexedOffer, MarketActivity];

// Postgres (for example Supabase) when DATABASE_URL is set, otherwise a local SQLite file.
export function databaseOptions(): TypeOrmModuleOptions {
  if (usesPostgres()) {
    return {
      type: "postgres",
      url: process.env.DATABASE_URL,
      ssl: postgresSsl(),
      entities,
      migrations: [CreatePostgresSchema1720000000000],
      migrationsRun: true,
      synchronize: false,
    };
  }

  return {
    type: "better-sqlite3",
    database: process.env.DATABASE_PATH ?? "./marketplace.sqlite",
    entities,
    migrations: [CreateIndexedOffers1710000000000, CreateMarketActivity1710000000001],
    migrationsRun: true,
    synchronize: false,
  };
}

// Hosted Postgres needs TLS. DATABASE_SSL_CA_FILE points at the provider's CA
// certificate so the server is verified; DATABASE_SSL=false is for a local server.
function postgresSsl() {
  if (process.env.DATABASE_SSL === "false") return false;
  const caFile = process.env.DATABASE_SSL_CA_FILE;
  if (caFile) return { ca: readFileSync(caFile, "utf8") };
  return { rejectUnauthorized: false };
}
