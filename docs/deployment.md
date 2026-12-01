# Deployment

The hosted stack follows the dev plan's free tiers:

| Component | Platform | What runs there |
|---|---|---|
| Blockchain | Polygon Amoy testnet | `EnergyToken` and `Marketplace` contracts |
| Database | Supabase | Postgres for the indexed offers and market history |
| Backend | Render | NestJS API, indexer, simulation and WebSocket gateway |
| Frontend | Vercel | Next.js dashboard |

Deploy them in that order, because each step needs values from the one before.
Everything below uses testnet funds only.

## 1. Contracts on Polygon Amoy

You need a wallet that holds only testnet funds (never reuse a mainnet key) and
some Amoy POL from a faucet such as <https://faucet.polygon.technology>. The
deploying wallet becomes the token owner, so it is also the key that mints
claimed surplus later.

An RPC URL is also needed. The public `https://rpc-amoy.polygon.technology`
works for a demo; a free Alchemy or Infura Amoy endpoint is more reliable.

```shell
cd smart-contracts
npx hardhat keystore set AMOY_RPC_URL
npx hardhat keystore set AMOY_PRIVATE_KEY
npx hardhat ignition deploy ignition/modules/EnergyMarketplace.ts --network amoy
```

The keystore keeps both values encrypted outside the repository. Ignition
prints the two contract addresses and stores them in the ignored
`ignition/deployments/chain-80002/deployed_addresses.json`.

Look up the `Marketplace` address on <https://amoy.polygonscan.com> and note
the block number of its creation transaction. The backend starts indexing from
that block.

To get ENRG to trade with, mint some to your wallet from the owner account (or
claim simulated surplus from the dashboard once the backend runs).

## 2. Database on Supabase

Create a free Supabase project and copy its Postgres connection string from
**Connect**. Use the **Session pooler** string (port 5432): Render has no IPv6
and Supabase's direct connection is IPv6 only. Replace `[YOUR-PASSWORD]` with
the database password.

The backend creates its tables on first start, so there is nothing to run in
Supabase. Use a fresh database for each new contract deployment, because the
indexer resumes from the newest block it has stored.

The connection is always encrypted. To also verify Supabase's certificate,
download its CA certificate from the project's database settings, add it to
the Render service as a secret file (Render mounts it under `/etc/secrets/`),
and set `DATABASE_SSL_CA_FILE` to that path.

## 3. Backend on Render

In Render choose **New > Blueprint** and select this repository. Render reads
`render.yaml` and asks for these values:

| Variable | Value |
|---|---|
| `RPC_URL` | The Amoy RPC URL from step 1 |
| `MARKETPLACE_ADDRESS` | `Marketplace` address from step 1 |
| `MARKETPLACE_DEPLOYMENT_BLOCK` | Block number of the `Marketplace` creation |
| `ENERGY_TOKEN_ADDRESS` | `EnergyToken` address from step 1 |
| `DATABASE_URL` | Supabase session pooler string from step 2 |
| `FRONTEND_ORIGIN` | The Vercel URL from step 4, for example `https://energy-marketplace.vercel.app` (set a placeholder first and update it after step 4) |
| `SIMULATION_MINTER_PRIVATE_KEY` | Optional: the deployer key, to let "Your home" claim surplus as ENRG. Leave empty to turn claiming off |
| `SIMULATION_HOME_WALLET` | Optional: the wallet that receives claimed ENRG |

Leave `BACKEND_PRIVATE_KEY` unset in production. It only powers the local demo
settlement endpoint, which would otherwise let anyone spend that wallet's POL.

Optional tuning: `INDEXER_BLOCK_RANGE` (blocks per log query, default 2000; lower
it if the RPC rejects ranges), `SIMULATION_TICK_MS`, `PRICING_BASE_WEI_PER_KWH`
and `PRICING_K_WEI_PER_KW`.

When the deploy finishes, `https://<service>.onrender.com/v1/health` returns
`{"status":"ok"}`. A free Render service sleeps after 15 minutes without
traffic and takes about a minute to wake, and the simulation restarts from
its initial state each time.

## 4. Frontend on Vercel

Import the repository in Vercel, set **Root Directory** to `frontend`, and keep
the detected Next.js settings. Add these environment variables:

| Variable | Value |
|---|---|
| `NEXT_PUBLIC_CHAIN` | `amoy` |
| `NEXT_PUBLIC_MARKETPLACE_ADDRESS` | `Marketplace` address |
| `NEXT_PUBLIC_ENERGY_TOKEN_ADDRESS` | `EnergyToken` address |
| `NEXT_PUBLIC_MARKETPLACE_API_URL` | The Render URL, for example `https://energy-marketplace-backend.onrender.com` |
| `NEXT_PUBLIC_RPC_URL` | Optional: an Amoy RPC URL for reads (defaults to the public one) |

Deploy, then put the Vercel URL into the backend's `FRONTEND_ORIGIN` on Render,
because the backend refuses API and WebSocket requests from other origins.

## 5. Check it

1. Open the Vercel URL. The "Live" badge appears once the backend is awake.
2. Connect MetaMask. The dashboard asks it to switch to Polygon Amoy.
3. Create an offer, then buy it from a second wallet (or the same one). The
   order, transaction history and analytics update within a few seconds,
   and both transactions appear on <https://amoy.polygonscan.com>.
