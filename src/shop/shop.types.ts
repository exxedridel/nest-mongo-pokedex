import { Actor } from '../pvp/pvp.types';
import { UserPublic } from '../messages/messages.types';
import type {
  CombatReward,
  GymBadgeId,
  StoredCombatReward,
} from './combat-rewards';

export const SHOP_CATALOG = {
  'poke-ball': 150,
  'great-ball': 300,
  'ultra-ball': 450,
  'full-restore': 350,
  'max-ether': 350,
  'max-elixir': 700,
  'max-revive': 300,
  'rare-candy': 300,
  'exp-share': 2000,
  tm: 500,
  bicycle: 1200,
} as const;
export type ShopItemId = keyof typeof SHOP_CATALOG;
export const MAX_SHOP_PRICE = Math.floor(Number.MAX_SAFE_INTEGER / 99);
export type ShopCatalog = {
  revision: number;
  prices: Record<ShopItemId, number>;
  /** Absent only in catalogues created before global capture difficulty. */
  captureDifficulty?: number;
  /** Only new player encounters adopt this setting; older catalogues use false. */
  automaticOpponents?: boolean;
};
export type BalanceAdjustment = {
  adjustmentId: string;
  requestId: string;
  adminUserId: number;
  userId: number;
  clientId: string;
  delta: number;
  balanceBefore: number;
  balanceAfter: number;
  walletRevision: number;
  status: 'pending' | 'applied' | 'cancelled';
  cancelledWalletRevision?: number;
  cancelledBalance?: number;
};
export type StoredBalanceAdjustment = BalanceAdjustment & {
  requestHash: string;
  createdAt?: number;
};
export type CenterPokemon = {
  captureId: string;
  pokemonId: number;
  name: string;
  image: string | null;
  level: number;
  currentHp: number;
  maxHp: number;
  statuses: string[];
  moves: { id: number; name: string; currentPp: number; maxPp: number }[];
  needsHealing: boolean;
};
export type CenterPreview = {
  userId: number;
  clientId: string;
  partyRevision: number;
  partyHash: string;
  pokemons: CenterPokemon[];
};
export type CenterHeal = {
  requestId: string;
  adminUserId: number;
  userId: number;
  clientId: string;
  captureIds: string[];
  partyHash: string;
  partyRevision: number;
  planHash: string;
  centerRevision: number;
  status: 'pending' | 'applied' | 'cancelled';
};
export type StoredCenterHeal = CenterHeal & { requestHash: string };
export const CONSUMABLE_ITEM_IDS = [
  'full-restore',
  'max-ether',
  'max-elixir',
  'max-revive',
] as const;
export type ConsumableItemId = (typeof CONSUMABLE_ITEM_IDS)[number];
export const BALL_ITEM_IDS = ['poke-ball', 'great-ball', 'ultra-ball'] as const;
export type BallItemId = (typeof BALL_ITEM_IDS)[number];
// Admin battle inventory excludes learning and wild-capture items.
export const USABLE_ITEM_IDS = [
  ...CONSUMABLE_ITEM_IDS,
  'tm',
  'rare-candy',
  ...BALL_ITEM_IDS,
] as const;
export type UsableItemId = (typeof USABLE_ITEM_IDS)[number];
export type ConsumptionAck = {
  clientId: string;
  throughSequence: number;
  rejected?: {
    operationId: string;
    sequence: number;
    itemId: UsableItemId;
    reason: 'INSUFFICIENT_ITEMS';
  }[];
};
export type ConsumptionOperation = {
  operationId: string;
  sequence: number;
  itemId: UsableItemId;
  quantity: 1;
  captureId: string;
  context: 'party' | 'local-battle';
  moveId?: number;
};
export type ConsumptionResult = ConsumptionOperation & {
  userId: number;
  clientId: string;
  status: 'accepted' | 'rejected';
  reason?: 'INSUFFICIENT_ITEMS';
  walletRevision: number;
};
export type StoredConsumption = ConsumptionResult & { requestHash: string };
export const ITEM_SQUARE_ITEM_IDS = [
  'poke-ball',
  'great-ball',
  'ultra-ball',
  'max-ether',
  'max-elixir',
  'full-restore',
] as const;
export type ItemSquareItemId = (typeof ITEM_SQUARE_ITEM_IDS)[number];
export type ItemSquareReward = {
  rewardId: string;
  userId: number;
  clientId: string;
  requestId: string;
  epoch: number;
  turn: number;
  occurredAt?: string;
  roll?: number;
  itemId?: ItemSquareItemId;
  quantity: 0 | 1;
  walletRevision: number;
  status: 'granted' | 'rejected';
  reason?: 'STALE_GAME';
};
export type StoredItemSquareReward = ItemSquareReward & { requestHash: string };
export function itemSquareItem(roll: number): ItemSquareItemId {
  if (!Number.isSafeInteger(roll) || roll < 0 || roll > 19)
    fail('INVALID_INPUT', 'La tirada de regalo no es válida.');
  if (roll <= 6) return 'poke-ball';
  if (roll <= 10) return 'great-ball';
  if (roll <= 13) return 'ultra-ball';
  if (roll <= 15) return 'max-ether';
  if (roll <= 17) return 'max-elixir';
  return 'full-restore';
}
export type Wallet = {
  userId: number;
  balance: number;
  revision: number;
  items: Partial<Record<ShopItemId, number>>;
  currencyVersion: 1;
  consumptionAck?: ConsumptionAck;
  /** Missing only on snapshots predating automatic combat rewards. */
  rewardEpoch?: number;
  badges?: GymBadgeId[];
};
export type Purchase = {
  /** Absent for purchases, including genuine purchases priced at zero. */
  kind?: 'gift';
  purchaseId: string;
  requestId: string;
  adminUserId: number;
  userId: number;
  clientId: string;
  itemId: ShopItemId;
  quantity: number;
  unitPrice: number;
  total: number;
  balanceBefore: number;
  balanceAfter: number;
  walletRevision: number;
  // Cancellation is used only by a gift that never changed the wallet.
  status: 'pending' | 'applied' | 'cancelled';
};
export type StoredPurchase = Purchase & {
  requestHash: string;
  createdAt?: number;
};
export type GameReset = {
  requestId: string;
  userId: number;
  clientId: string;
  walletRevision: number;
  /** New reset intents grant six normal Poké Balls; absent preserves legacy. */
  starterItemsVersion?: 1;
  status: 'pending' | 'applied' | 'cancelled';
};
export type StoredGameReset = GameReset & { requestHash: string };
export type ItemUse = {
  requestId: string;
  userId: number;
  clientId: string;
  itemId: UsableItemId;
  moveId?: number;
  captureId: string;
  context: 'party' | 'local-battle';
  planHash: string;
  expectedWalletRevision: number;
  /** Present only for throws confirmed against a versioned capture quote. */
  captureRevision?: number;
  walletRevision: number;
  status: 'pending' | 'applied' | 'cancelled';
};
export type StoredItemUse = ItemUse & { requestHash: string };
export type WalletRecord = Omit<Wallet, 'consumptionAck'> & {
  storageRevision: number;
  purchases: StoredPurchase[];
  // Absent on wallets created before game reset support.
  resets?: StoredGameReset[];
  uses?: StoredItemUse[];
  adjustments?: StoredBalanceAdjustment[];
  centerRevision?: number;
  centerHeals?: StoredCenterHeal[];
  consumptions?: StoredConsumption[];
  consumptionClients?: { clientId: string; throughSequence: number }[];
  battleUses?: {
    key: string;
    battleId: string;
    commandId: string;
    itemId?: ConsumableItemId;
    moveId?: number;
  }[];
  rewards?: StoredCombatReward[];
  itemSquareRewards?: StoredItemSquareReward[];
};
export type ShopActor = Actor & {
  ready: boolean;
  localBattle: boolean;
  supportsBalanceAdjustments: boolean;
  supportsCenterHealing: boolean;
  supportsItemGifts: boolean;
  supportsBackgroundItemUses: boolean;
  pendingConsumption: boolean;
};
export type ShopPlayer = {
  user: UserPublic;
  clientId: string;
  online: boolean;
  ready: boolean;
  inBattle: boolean;
  wallet: Wallet | null;
  pending: boolean;
  pendingReset?: boolean;
  pendingUse?: boolean;
  pendingAdjustment?: boolean;
  supportsBalanceAdjustments?: boolean;
  pendingCenter?: boolean;
  supportsCenterHealing?: boolean;
  supportsItemGifts?: boolean;
  supportsBackgroundItemUses?: boolean;
  pendingConsumption?: boolean;
};
export type ShopState = {
  /** One manual item-square confirmation per account/game/registered turn. */
  itemSquareRewardsVersion?: 1;
  itemSquareReward?: ItemSquareReward;
  itemSquareRewards?: ItemSquareReward[];
  /** Credits one durable player-side release without uploading its Party. */
  releaseRewardsVersion?: 1 | 2;
  /** Capability advertisement only; never stored in wallets or catalogues. */
  resetStarterItemsVersion?: 1;
  rewards?: CombatReward[];
  consumptions?: ConsumptionResult[];
  catalog?: ShopCatalog;
  adjustment?: BalanceAdjustment;
  adjustments?: BalanceAdjustment[];
  wallet?: Wallet;
  players?: ShopPlayer[];
  purchases?: Purchase[];
  resets?: GameReset[];
  reset?: GameReset;
  uses?: ItemUse[];
  use?: ItemUse;
  centerPreview?: CenterPreview;
  centerHeal?: CenterHeal;
  centerHeals?: CenterHeal[];
};
export class ShopError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}
export const fail = (code: string, message: string): never => {
  throw new ShopError(code, message);
};
export const clone = <T>(value: T): T => structuredClone(value);
export function walletView(record: WalletRecord, clientId?: string): Wallet {
  const stream = record.consumptionClients?.find(
    (entry) => entry.clientId === clientId,
  );
  const rejected = (record.consumptions ?? [])
    .filter(
      (entry) => entry.clientId === clientId && entry.status === 'rejected',
    )
    .map(({ operationId, sequence, itemId, reason }) => ({
      operationId,
      sequence,
      itemId,
      reason,
    }));
  return clone({
    userId: record.userId,
    rewardEpoch: record.rewardEpoch ?? 0,
    badges: record.badges ?? [],
    balance: record.balance,
    revision: record.revision,
    items: record.items,
    currencyVersion: record.currencyVersion,
    ...(stream
      ? {
          consumptionAck: {
            ...stream,
            ...(rejected.length ? { rejected } : {}),
          },
        }
      : {}),
  });
}
export function purchaseView(record: StoredPurchase): Purchase {
  const { requestHash: _, createdAt: __, ...purchase } = record;
  return clone(purchase);
}
export function resetView(record: StoredGameReset): GameReset {
  const { requestHash: _, ...reset } = record;
  return clone(reset);
}
export function useView(record: StoredItemUse): ItemUse {
  const { requestHash: _, ...use } = record;
  return clone(use);
}
export function centerView(record: StoredCenterHeal): CenterHeal {
  const { requestHash: _, ...receipt } = record;
  return clone(receipt);
}
