import { Module } from "@nestjs/common";
import { DatabaseModule } from "./database/database.module";
import { HealthController } from "./modules/health/health.controller";
import { MarketplaceModule } from "./modules/marketplace/marketplace.module";
import { SimulationModule } from "./modules/simulation/simulation.module";
import { TransactionsModule } from "./modules/transactions/transactions.module";

@Module({
  imports: [DatabaseModule, MarketplaceModule, SimulationModule, TransactionsModule],
  controllers: [HealthController],
})
export class AppModule {}
