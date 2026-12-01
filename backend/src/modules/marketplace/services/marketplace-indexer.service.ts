import { Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { Contract, ContractEventPayload, EventLog, JsonRpcProvider } from "ethers";
import { RealtimeGateway } from "../../realtime/realtime.gateway";
import { MarketActivityKind } from "../entities/market-activity.entity";
import { IndexedOfferRepository } from "../repositories/indexed-offer.repository";
import { MarketActivityRepository } from "../repositories/market-activity.repository";
import { summarizeMarket } from "./market-analytics";

const MARKETPLACE_ABI = [
  "event SellOrderCreated(uint256 indexed orderId, address indexed seller, uint256 quantity, uint256 price, uint256 timestamp)",
  "event EnergyPurchased(uint256 indexed orderId, address indexed buyer, address indexed seller, uint256 quantity, uint256 price)",
  "event SellOrderCancelled(uint256 indexed orderId, address indexed seller)",
] as const;

@Injectable()
export class MarketplaceIndexerService implements OnModuleInit, OnModuleDestroy {
  private readonly contract: Contract;
  private readonly deploymentBlock: number;
  private readonly blockRange: number;

  constructor(
    private readonly offerRepository: IndexedOfferRepository,
    private readonly activityRepository: MarketActivityRepository,
    private readonly realtime: RealtimeGateway,
  ) {
    const rpcUrl = process.env.RPC_URL;
    const marketplaceAddress = process.env.MARKETPLACE_ADDRESS;
    const deploymentBlock = process.env.MARKETPLACE_DEPLOYMENT_BLOCK ?? "0";

    if (!rpcUrl || !marketplaceAddress) {
      throw new Error("RPC_URL and MARKETPLACE_ADDRESS are required");
    }

    this.deploymentBlock = Number(deploymentBlock);
    if (!Number.isSafeInteger(this.deploymentBlock) || this.deploymentBlock < 0) {
      throw new Error("MARKETPLACE_DEPLOYMENT_BLOCK must be a non-negative integer");
    }

    this.blockRange = Number(process.env.INDEXER_BLOCK_RANGE ?? "2000");
    if (!Number.isSafeInteger(this.blockRange) || this.blockRange < 1) {
      throw new Error("INDEXER_BLOCK_RANGE must be a positive integer");
    }

    // Polling getLogs works on every RPC; many public endpoints drop log filters.
    this.contract = new Contract(
      marketplaceAddress,
      MARKETPLACE_ABI,
      new JsonRpcProvider(rpcUrl, undefined, { polling: true }),
    );
  }

  async onModuleInit() {
    await this.backfill();
    this.contract.on("SellOrderCreated", this.handleOrderCreated);
    this.contract.on("EnergyPurchased", this.handleOrderPurchased);
    this.contract.on("SellOrderCancelled", this.handleOrderCancelled);
  }

  onModuleDestroy() {
    this.contract.removeAllListeners();
  }

  async getActiveOffers() {
    return this.offerRepository.findActive();
  }

  async getHistory(account?: string) {
    return this.activityRepository.findRecent(account);
  }

  async getAnalytics() {
    const [activity, activeOffers] = await Promise.all([
      this.activityRepository.findAll(),
      this.offerRepository.countActive(),
    ]);
    return summarizeMarket(activity, activeOffers, new Date());
  }

  // Replays past events in block ranges small enough for public RPCs, resuming
  // after the newest block already stored so a restart only fetches what's new.
  private async backfill() {
    const provider = this.contract.runner?.provider;
    if (!provider) throw new Error("Marketplace contract has no provider");
    const latestBlock = await provider.getBlockNumber();
    const lastIndexed = await this.activityRepository.latestBlockNumber();
    let fromBlock = Math.max(this.deploymentBlock, lastIndexed ?? 0);

    while (fromBlock <= latestBlock) {
      const toBlock = Math.min(fromBlock + this.blockRange - 1, latestBlock);
      const events = await this.contract.queryFilter("*", fromBlock, toBlock);
      for (const event of events) {
        if (event instanceof EventLog && event.args) await this.replay(event);
      }
      fromBlock = toBlock + 1;
    }
  }

  private async replay(event: EventLog) {
    const args = event.args;
    switch (event.eventName) {
      case "SellOrderCreated":
        return this.handleOrderCreated(args.orderId, args.seller, args.quantity, args.price, args.timestamp, event);
      case "EnergyPurchased":
        return this.handleOrderPurchased(args.orderId, args.buyer, args.seller, args.quantity, args.price, event);
      case "SellOrderCancelled":
        return this.handleOrderCancelled(args.orderId, args.seller, event);
    }
  }

  private readonly handleOrderCreated = async (
    orderId: bigint,
    seller: string,
    quantity: bigint,
    price: bigint,
    timestamp: bigint,
    event: EventLog | ContractEventPayload,
  ) => {
    const log = toEventLog(event);
    await this.offerRepository.upsertCreated({
      orderId: orderId.toString(),
      seller,
      quantity: quantity.toString(),
      priceWei: price.toString(),
      timestamp: timestamp.toString(),
      active: true,
      createdBlock: log.blockNumber,
      createdTxHash: log.transactionHash,
      createdLogIndex: log.index,
    });
    await this.recordActivity("created", log, {
      orderId,
      seller,
      buyer: null,
      quantity,
      price,
    });
  };

  private readonly handleOrderPurchased = async (
    orderId: bigint,
    buyer: string,
    seller: string,
    quantity: bigint,
    price: bigint,
    event: EventLog | ContractEventPayload,
  ) => {
    await this.offerRepository.markInactive(orderId);
    await this.recordActivity("purchased", toEventLog(event), {
      orderId,
      seller,
      buyer,
      quantity,
      price,
    });
  };

  private readonly handleOrderCancelled = async (
    orderId: bigint,
    seller: string,
    event: EventLog | ContractEventPayload,
  ) => {
    await this.offerRepository.markInactive(orderId);
    // The cancel event carries no amounts, so take them from the indexed offer.
    const offer = await this.offerRepository.findById(orderId);
    await this.recordActivity("cancelled", toEventLog(event), {
      orderId,
      seller,
      buyer: null,
      quantity: BigInt(offer?.quantity ?? "0"),
      price: BigInt(offer?.priceWei ?? "0"),
    });
  };

  private async recordActivity(
    kind: MarketActivityKind,
    log: EventLog,
    details: {
      orderId: bigint;
      seller: string;
      buyer: string | null;
      quantity: bigint;
      price: bigint;
    },
  ) {
    const block = await log.getBlock();
    const recorded = await this.activityRepository.record({
      kind,
      orderId: details.orderId.toString(),
      seller: details.seller,
      buyer: details.buyer,
      quantity: details.quantity.toString(),
      priceWei: details.price.toString(),
      blockNumber: log.blockNumber,
      blockTimestamp: block.timestamp.toString(),
      txHash: log.transactionHash,
      logIndex: log.index,
    });
    if (recorded) this.realtime.broadcast("market.activity", recorded);
  }
}

// Backfill passes the EventLog itself; live listeners pass a payload wrapping it.
function toEventLog(event: EventLog | ContractEventPayload): EventLog {
  return event instanceof ContractEventPayload ? event.log : event;
}
