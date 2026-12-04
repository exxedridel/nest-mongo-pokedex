import { PlayerActivityService } from '../src/messages/player-activity.service';
import { Actor } from '../src/pvp/pvp.types';
import { MemoryShopRepository } from '../src/shop/shop.repository';
import { ShopService } from '../src/shop/shop.service';
import { itemSquareItem } from '../src/shop/shop.types';

describe('Player item-square gifts in the central Bag', () => {
  let repository: MemoryShopRepository;
  let activity: PlayerActivityService;
  let service: ShopService;
  let player: Actor;
  let authenticate: jest.Mock;
  let roll: jest.SpyInstance;
  const claim = (turn = 1, overrides: Record<string, unknown> = {}) => ({
    requestId: `gift-${turn}`,
    clientId: 'gift-client',
    epoch: 0,
    turn,
    ...overrides,
  });
  beforeEach(async () => {
    player = {
      user: {
        id: 2,
        email: 'gift@example.test',
        first_name: 'Gift',
        last_name: 'QA',
        role: 'player',
      },
      token: 'gift-token',
      clientId: 'gift-client',
      socketId: 'gift-socket',
    };
    repository = new MemoryShopRepository();
    activity = new PlayerActivityService();
    authenticate = jest.fn(async () => ({ user: player.user }));
    service = new ShopService(repository, { authenticate } as any, activity);
    await service.onModuleInit();
    service.connect(player);
    await service.presence(player, { ready: true, localBattle: false });
    roll = jest
      .spyOn(require('crypto'), 'randomInt')
      .mockReturnValue(0 as never);
  });
  afterEach(() => jest.restoreAllMocks());

  it.each(
    Array.from({ length: 20 }, (_, value) => [
      value,
      value <= 6
        ? 'poke-ball'
        : value <= 10
          ? 'great-ball'
          : value <= 13
            ? 'ultra-ball'
            : value <= 15
              ? 'max-ether'
              : value <= 17
                ? 'max-elixir'
                : 'full-restore',
    ]),
  )(
    'roll %s grants exactly one %s without changing money',
    async (value: number, itemId: string) => {
      roll.mockReturnValue(value);
      const before = await repository.get(2);
      const result = await service.itemGiftClaim(player, claim());
      expect(result.itemSquareRewardsVersion).toBe(1);
      expect(result.itemSquareReward.occurredAt).toBe(
        new Date(result.itemSquareReward.occurredAt).toISOString(),
      );
      expect(result.itemSquareReward).toMatchObject({
        rewardId: 'item-square:0:1',
        userId: 2,
        clientId: player.clientId,
        requestId: 'gift-1',
        epoch: 0,
        turn: 1,
        roll: value,
        itemId,
        quantity: 1,
        walletRevision: 1,
        status: 'granted',
      });
      expect(result.wallet).toMatchObject({
        balance: before.balance,
        revision: 1,
        items: { [itemId]: 1 },
      });
      expect((await repository.get(2)).purchases).toEqual(before.purchases);
      expect(roll).toHaveBeenCalledWith(0, 20);
      expect(roll).toHaveBeenCalledTimes(1);
    },
  );
  it('validates pure roll mapping and rejects values outside the twenty outcomes', () => {
    for (const invalid of [-1, 20, 1.5, Infinity, NaN])
      expect(() => itemSquareItem(invalid)).toThrow();
  });
  it('replays the first canonical account/game/turn result across request IDs and browsers without another draw', async () => {
    const first = await service.itemGiftClaim(player, claim());
    roll.mockReturnValue(19);
    const other = {
      ...player,
      clientId: 'other-browser',
      socketId: 'other-socket',
    };
    service.connect(other);
    const repeated = await service.itemGiftClaim(
      other,
      claim(1, { requestId: 'different-id', clientId: other.clientId }),
    );
    expect(repeated.itemSquareReward).toEqual(first.itemSquareReward);
    expect(repeated.wallet.items).toEqual({ 'poke-ball': 1 });
    expect(repeated.wallet.revision).toBe(1);
    expect(roll).toHaveBeenCalledTimes(1);
    const next = await service.itemGiftClaim(player, claim(2));
    expect(next.wallet.items).toEqual({ 'poke-ball': 1, 'full-restore': 1 });
    expect((await repository.get(2)).itemSquareRewards).toHaveLength(2);
  });
  it('guards payload, identity, role and request retargeting before new grants', async () => {
    for (const payload of [
      claim(0),
      claim(-1),
      claim(1.5),
      claim(1, { epoch: -1 }),
      claim(1, { itemId: 'full-restore' }),
      claim(1, { roll: 19 }),
      claim(1, { quantity: 3 }),
      claim(1, { userId: 3 }),
    ])
      await expect(
        service.itemGiftClaim(player, payload),
      ).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    await expect(
      service.itemGiftClaim(player, claim(1, { clientId: 'wrong' })),
    ).rejects.toMatchObject({ code: 'OWNER_REQUIRED' });
    const admin = {
      ...player,
      socketId: 'admin',
      user: { ...player.user, id: 1, role: 'admin' as const },
    };
    service.connect(admin);
    await expect(service.itemGiftClaim(admin, claim())).rejects.toMatchObject({
      code: 'PLAYER_REQUIRED',
    });
    authenticate.mockResolvedValueOnce({
      user: { ...player.user, role: 'admin' },
    });
    await expect(service.itemGiftClaim(player, claim())).rejects.toMatchObject({
      code: 'INVALID_PLAYER',
    });
    expect(roll).not.toHaveBeenCalled();
    await service.itemGiftClaim(player, claim());
    await expect(
      service.itemGiftClaim(player, claim(2, { requestId: 'gift-1' })),
    ).rejects.toMatchObject({ code: 'REQUEST_CONFLICT' });
    expect((await repository.get(2)).revision).toBe(1);
  });
  it('serializes double clicks and preserves one selected outcome through CAS collisions', async () => {
    let collide = true;
    const original = repository.compareAndSwap.bind(repository);
    jest
      .spyOn(repository, 'compareAndSwap')
      .mockImplementation(async (row, previous) => {
        if (collide) {
          collide = false;
          return false;
        }
        return original(row, previous);
      });
    roll.mockReturnValueOnce(13).mockReturnValue(19);
    const results = await Promise.all([
      service.itemGiftClaim(player, claim()),
      service.itemGiftClaim(player, claim()),
    ]);
    expect(results[0].itemSquareReward).toEqual(results[1].itemSquareReward);
    expect(results[0].wallet.items).toEqual({ 'ultra-ball': 1 });
    expect(roll).toHaveBeenCalledTimes(1);
    expect((await repository.get(2)).revision).toBe(1);
  });
  it('two Nest service instances sharing the same CAS wallet still keep the first canonical draw', async () => {
    const otherActivity = new PlayerActivityService();
    const otherService = new ShopService(
      repository,
      { authenticate } as any,
      otherActivity,
    );
    await otherService.onModuleInit();
    otherService.connect(player);
    await otherService.presence(player, { ready: true, localBattle: false });
    const result = await Promise.all([
      service.itemGiftClaim(player, claim()),
      otherService.itemGiftClaim(
        player,
        claim(1, { requestId: 'other-request' }),
      ),
    ]);
    expect(result[0].itemSquareReward).toEqual(result[1].itemSquareReward);
    expect((await repository.get(2)).itemSquareRewards).toHaveLength(1);
    expect((await repository.get(2)).items['poke-ball']).toBe(1);
  });
  it('new grants wait for ready state, purchases, local/admin battles and unsynchronized consumption; replays remain readable', async () => {
    await service.presence(player, { ready: false, localBattle: false });
    await expect(service.itemGiftClaim(player, claim())).rejects.toMatchObject({
      code: 'PLAYER_NOT_READY',
    });
    await service.presence(player, { ready: true, localBattle: true });
    await expect(service.itemGiftClaim(player, claim())).rejects.toMatchObject({
      code: 'PLAYER_IN_BATTLE',
    });
    await service.presence(player, { ready: true, localBattle: false });
    for (const name of ['shop', 'battle', 'consumption-queue']) {
      activity.register(name, async () => [2]);
      await expect(
        service.itemGiftClaim(player, claim()),
      ).rejects.toMatchObject({ code: 'PLAYER_BUSY' });
      activity.register(name, async () => []);
    }
    expect(roll).not.toHaveBeenCalled();
    const first = await service.itemGiftClaim(player, claim());
    activity.register('battle', async () => [2]);
    await service.presence(player, { ready: false, localBattle: true });
    expect(
      (await service.itemGiftClaim(player, claim())).itemSquareReward,
    ).toEqual(first.itemSquareReward);
    expect(roll).toHaveBeenCalledTimes(1);
  });
  it('committed reset permits the same turn in the new epoch and rejects older unclaimed turns without items or RNG', async () => {
    const old = await service.itemGiftClaim(player, claim());
    const reset = await service.reset(player, {
      requestId: 'new-game',
      expectedWalletRevision: 1,
      starterItemsVersion: 1,
    });
    const stale = await service.itemGiftClaim(player, claim(2));
    expect(stale.itemSquareReward).toMatchObject({
      rewardId: 'item-square:0:2',
      status: 'rejected',
      reason: 'STALE_GAME',
      quantity: 0,
    });
    expect(stale.itemSquareReward).not.toHaveProperty('roll');
    expect(stale.itemSquareReward).not.toHaveProperty('itemId');
    expect(stale.wallet.items).toEqual({ 'poke-ball': 6 });
    expect(
      (await service.itemGiftClaim(player, claim())).itemSquareReward,
    ).toEqual(old.itemSquareReward);
    expect(roll).toHaveBeenCalledTimes(1);
    await service.resetApplied(player, {
      requestId: 'new-game',
      revision: reset.reset.walletRevision,
    });
    const fresh = await service.itemGiftClaim(
      player,
      claim(1, { requestId: 'fresh-gift', epoch: 1 }),
    );
    expect(fresh.wallet).toMatchObject({
      balance: 500,
      items: { 'poke-ball': 7 },
    });
    expect(fresh.itemSquareReward).toMatchObject({
      rewardId: 'item-square:1:1',
      status: 'granted',
      quantity: 1,
    });
    expect(
      (await service.itemGiftClaim(player, claim(2))).wallet.items,
    ).toEqual({ 'poke-ball': 7 });
  });
  it('rejects a future epoch without reserving that future game or poisoning its later valid turn', async () => {
    const before = await repository.get(2);
    await expect(
      service.itemGiftClaim(player, claim(1, { epoch: 1 })),
    ).rejects.toMatchObject({ code: 'FUTURE_GAME' });
    expect(await repository.get(2)).toEqual(before);
    expect(roll).not.toHaveBeenCalled();
    const reset = await service.reset(player, {
      requestId: 'new-game',
      expectedWalletRevision: 0,
      starterItemsVersion: 1,
    });
    await service.resetApplied(player, {
      requestId: 'new-game',
      revision: reset.reset.walletRevision,
    });
    const valid = await service.itemGiftClaim(player, claim(1, { epoch: 1 }));
    expect(valid.itemSquareReward).toMatchObject({
      rewardId: 'item-square:1:1',
      status: 'granted',
      quantity: 1,
    });
    expect(valid.wallet.items).toEqual({ 'poke-ball': 7 });
    expect((await repository.get(2)).itemSquareRewards).toHaveLength(1);
  });
  it('returns recent thirty plus exact old receipts and validates paired exact lookup fields', async () => {
    for (let turn = 1; turn <= 35; turn++)
      await service.itemGiftClaim(player, claim(turn));
    const state = await service.sync(player);
    expect(state.itemSquareRewards).toHaveLength(30);
    expect(state.itemSquareRewards[0].turn).toBe(6);
    expect(
      (await service.sync(player, { itemSquareTurn: 1, itemSquareEpoch: 0 }))
        .itemSquareReward.turn,
    ).toBe(1);
    expect(
      (await service.itemGiftClaim(player, claim())).itemSquareReward.turn,
    ).toBe(1);
    expect((await repository.get(2)).items['poke-ball']).toBe(35);
    for (const payload of [
      { itemSquareTurn: 1 },
      { itemSquareEpoch: 0 },
      { itemSquareTurn: 0, itemSquareEpoch: 0 },
    ])
      await expect(service.sync(player, payload)).rejects.toMatchObject({
        code: 'INVALID_INPUT',
      });
    expect(state.itemSquareRewards[0]).not.toHaveProperty('requestHash');
  });
  it('read-only sync advertises capability without backfilling a ledger or modifying older receipts', async () => {
    const before = await repository.get(2);
    expect(before.itemSquareRewards).toBeUndefined();
    expect((await service.sync(player)).itemSquareRewardsVersion).toBe(1);
    expect((await service.sync(player)).itemSquareRewards).toEqual([]);
    expect(await repository.get(2)).toEqual(before);
  });
  it('failed storage leaves the account unchanged and retries the same confirmation without duplicate grants', async () => {
    const original = repository.compareAndSwap.bind(repository);
    const write = jest
      .spyOn(repository, 'compareAndSwap')
      .mockRejectedValueOnce(new Error('storage unavailable'));
    const before = await repository.get(2);
    await expect(service.itemGiftClaim(player, claim())).rejects.toThrow(
      'storage unavailable',
    );
    expect(await repository.get(2)).toEqual(before);
    write.mockImplementation(original);
    await service.itemGiftClaim(player, claim());
    await service.itemGiftClaim(player, claim());
    expect((await repository.get(2)).items['poke-ball']).toBe(1);
  });
});
