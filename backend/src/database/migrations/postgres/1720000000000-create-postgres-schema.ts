import { MigrationInterface, QueryRunner } from "typeorm";

// The same schema as the SQLite migrations, in Postgres syntax.
export class CreatePostgresSchema1720000000000 implements MigrationInterface {
  name = "CreatePostgresSchema1720000000000";

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "indexed_offers" (
        "order_id" text PRIMARY KEY NOT NULL,
        "seller" text NOT NULL,
        "quantity" text NOT NULL,
        "price_wei" text NOT NULL,
        "timestamp" text NOT NULL,
        "active" boolean NOT NULL DEFAULT true,
        "created_block" integer,
        "created_tx_hash" text,
        "created_log_index" integer,
        "updated_at" timestamptz NOT NULL
      )
    `);
    await queryRunner.query(`CREATE INDEX "idx_indexed_offers_active" ON "indexed_offers" ("active")`);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "uq_indexed_offers_created_event"
      ON "indexed_offers" ("created_tx_hash", "created_log_index")
    `);
    await queryRunner.query(`
      CREATE TABLE "market_activity" (
        "id" serial PRIMARY KEY NOT NULL,
        "kind" text NOT NULL,
        "order_id" text NOT NULL,
        "seller" text NOT NULL,
        "buyer" text,
        "quantity" text NOT NULL,
        "price_wei" text NOT NULL,
        "block_number" integer NOT NULL,
        "block_timestamp" text NOT NULL,
        "tx_hash" text NOT NULL,
        "log_index" integer NOT NULL
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "uq_market_activity_event" ON "market_activity" ("tx_hash", "log_index")
    `);
    await queryRunner.query(`CREATE INDEX "idx_market_activity_seller" ON "market_activity" ("seller")`);
    await queryRunner.query(`CREATE INDEX "idx_market_activity_buyer" ON "market_activity" ("buyer")`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "market_activity"`);
    await queryRunner.query(`DROP TABLE "indexed_offers"`);
  }
}
