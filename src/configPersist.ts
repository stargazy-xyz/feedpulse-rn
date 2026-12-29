/** cacheKey ごとの、プロセス内で反映済みの最大 fetchedAt。共有ストアへの古い書き込みを防ぐ。 */
const floorByKey = new Map<string, number>();

let configureGeneration = 0;

/** `configure` のたびに増える。旧クライアントの遅延保存を無効化する。 */
export function bumpConfigureGeneration(): number {
  return ++configureGeneration;
}

export function getConfigureGeneration(): number {
  return configureGeneration;
}

export function isSupersededConfigureGeneration(bornGeneration: number): boolean {
  return bornGeneration < configureGeneration;
}

export function bumpConfigPersistFloor(key: string, fetchedAt: number): void {
  const cur = floorByKey.get(key) ?? 0;
  if (fetchedAt >= cur) floorByKey.set(key, fetchedAt);
}

/** この fetchedAt のペイロードを永続化してよいか（より新しい反映済み値が無いこと）。 */
export function mayPersistConfig(key: string, fetchedAt: number): boolean {
  return fetchedAt >= (floorByKey.get(key) ?? 0);
}

/** @internal Jest などテスト間の状態リセット用。 */
export function __resetConfigPersistForTests(): void {
  floorByKey.clear();
  configureGeneration = 0;
}