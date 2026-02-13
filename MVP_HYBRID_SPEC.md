# Hybrid Prediction Market MVP Spec

## 1) Architecture

### On-chain (Arbitrum)
- **Vault**: USDC deposit/withdraw and internal balances (`available`, `locked`).
- **MarketFactory**: market creation and parameter storage.
- **MarketCore**: account-based YES-share position accounting, fill settlement, and post-resolution claims.
- **ResolutionModule (Optimistic)**: operator proposes outcome, users can challenge during a challenge window with bonds.
- **FeeTreasury**: collects trading fees.

### Off-chain
- **Orderbook + Matching Engine**: signed order intake, cancellation, matching.
- **Realtime WS Stream**: orderbook/ticker/trades/user updates.
- **Indexer**: tracks on-chain events into DB.
- **Risk Service**: pre-checks balances/limits before matching.

## 2) Product Model
- Single instrument model: **YES shares** priced in `[0,1]` USDC.
- Resolution payout per YES share:
  - YES outcome: `1.0` USDC
  - NO outcome: `0.0` USDC
  - INVALID outcome (recommended): `0.5` USDC
- UI “No” interaction can map to SELL YES semantics for MVP simplicity.

## 3) Hybrid Trading Flow
1. User creates an order in UI and signs via **EIP-712**.
2. Order is sent to off-chain orderbook.
3. Matching engine creates fill batches.
4. Relayer submits `settleFills(marketId, fills[])` on-chain.
5. Contract enforces:
   - signature validity
   - expiry/nonce checks
   - balance sufficiency
   - limit/slippage checks
   - fee accounting and position updates

## 4) Optimistic Resolution (MVP default)
Parameters:
- `proposerBond`
- `challengerBond`
- `challengeWindow` (24~72h suggested)

State flow:
1. `proposeOutcome(marketId, outcome, evidenceURI)` + proposer bond.
2. During window: `challengeOutcome(marketId, evidenceURI)` + challenger bond.
3. If no challenge: `finalizeOutcome(marketId)` auto-finalizes.
4. If challenged: admin/multisig executes `resolveDispute(marketId, finalOutcome)`.

Design requirement: resolution module should stay replaceable for future UMA OO integration.

## 5) Solidity Interface Targets

### Vault
- `deposit(uint256 amount)`
- `withdraw(uint256 amount)`
- `balanceOf(address user) returns (uint256 available, uint256 locked)`

### MarketFactory
- `createMarket(MarketParams params) returns (uint256 marketId)`
- `getMarket(uint256 marketId)`

### MarketCore
- `settleFills(uint256 marketId, Fill[] calldata fills)`
- `cancelOrder(uint256 marketId, bytes32 orderHash)` (optional)
- `getPosition(uint256 marketId, address user)`
- `claim(uint256 marketId)`

### ResolutionModule
- `proposeOutcome(uint256 marketId, Outcome outcome, string evidenceURI)`
- `challengeOutcome(uint256 marketId, string evidenceURI)`
- `finalizeOutcome(uint256 marketId)`
- `resolveDispute(uint256 marketId, Outcome finalOutcome)`

## 6) EIP-712 Order Schema (MVP)

```solidity
// domain: name, version, chainId, verifyingContract
struct Order {
    address trader;
    uint256 marketId;
    uint8 side;            // 0=BUY, 1=SELL
    uint256 priceE6;       // USDC 6 decimals, normalized to [0, 1e6]
    uint256 qtyE18;        // share quantity (18 decimals)
    uint64 expiry;
    uint64 nonce;
    uint8 tif;             // 0=GTC, 1=IOC
    uint16 maxSlippageBps; // optional for IOC-style entries
}
```

Type string:
```text
Order(address trader,uint256 marketId,uint8 side,uint256 priceE6,uint256 qtyE18,uint64 expiry,uint64 nonce,uint8 tif,uint16 maxSlippageBps)
```

## 7) Fill Structure for `settleFills`

```solidity
struct Fill {
    Order makerOrder;
    bytes makerSig;
    address taker;
    uint256 fillQtyE18;
    uint256 fillPriceE6;
    uint16 feeBps;
}
```

Validation notes:
- `fillQtyE18 <= remaining(order)`
- buy fills require `fillPriceE6 <= makerOrder.priceE6`
- sell fills require `fillPriceE6 >= makerOrder.priceE6`
- enforce nonce usage and replay protection

## 8) REST + WebSocket Contract (MVP)

### REST
- `GET /markets`
- `GET /markets/{id}`
- `GET /orderbook/{id}?depth=50`
- `GET /trades/{id}?limit=200`
- `GET /me/balances`
- `GET /me/orders?marketId=...`
- `POST /orders`
- `POST /orders/cancel`

### WS channels
- `orderbook:{marketId}` (snapshot + deltas)
- `ticker:{marketId}` (bestBid/bestAsk/mid/last/volume)
- `trades:{marketId}`
- `user:{address}`

Example messages:

```json
{
  "channel": "ticker:42",
  "type": "update",
  "ts": 1730000000123,
  "data": {
    "bestBid": "0.482000",
    "bestAsk": "0.486000",
    "mid": "0.484000",
    "last": "0.485000",
    "volume24h": "128430.52"
  }
}
```

```json
{
  "channel": "trades:42",
  "type": "trade",
  "ts": 1730000000456,
  "data": {
    "price": "0.485000",
    "qty": "25.000000000000000000",
    "side": "buy",
    "tradeId": "42-991283"
  }
}
```

```json
{
  "channel": "user:0xabc...",
  "type": "order_update",
  "ts": 1730000000888,
  "data": {
    "orderId": "0xhash",
    "marketId": 42,
    "status": "partially_filled",
    "filledQty": "10.0",
    "remainingQty": "15.0"
  }
}
```

## 9) UI/UX Rules
- Trade panel states:
  - `FLAT`: show **Yes / No**
  - `LONG_YES`: show **Buy / Sell**
- Quantity presets: `[1] [5] [10] [Max]` + manual input.
- One-click entry can submit IOC order; unfilled remainder auto-canceled.

### 0.0X PnL multiple
- `seed = cumulative deployed USDC`
- `liquidationValue = yesShares * bestBid`
- `multiple = liquidationValue / seed`
- Display fixed two decimals (e.g., `1.07X`).

## 10) Security + Operations Checklist
- Handle USDC 6-decimal math carefully.
- Keep EIP-712 domain separation strict (`chainId`, `verifyingContract`).
- Maintain robust nonce/replay prevention.
- Batch settlement for gas efficiency.
- Add `pause()` controls for Vault/MarketCore.
- Prefer multisig (and timelock when possible) for operator privileges.

## 11) Suggested Build Order
1. Frontend prototype (dark theme, dummy WS, worm chart, trade panel state machine).
2. On-chain MVP (Vault, MarketFactory/Core, EIP-712 verify, settleFills).
3. Off-chain engine (orderbook/matching/WS + relayer).
4. Optimistic resolution + claim flows.

