const pick = jest.fn();
const cancel = jest.fn();
let os = 'ios';
jest.mock('react-native', () => ({
  get Platform() { return { OS: os }; },
  NativeModules: { FeedpulsePicker: { pickTarget: (...a: unknown[]) => pick(...a), cancelPick: () => cancel() } },
}));

import { pickTarget, cancelPickTarget, FeedpulsePickError, PICK_TARGET_MAX_WAIT_MS } from '../picker';
import { sanitizeTarget } from '../target';

beforeEach(() => { pick.mockReset(); cancel.mockReset(); os = 'ios'; });

test('testID が target.id になり platform は react-native に上書き', async () => {
  pick.mockResolvedValue({ platform: 'ios', id: 'checkout-button', rect: { x: 1, y: 2, w: 3, h: 4 }, label: 'Buy' });
  const t = await pickTarget({ screen: 'Checkout' });
  expect(t).toEqual({ platform: 'react-native', id: 'checkout-button', rect: { x: 1, y: 2, w: 3, h: 4 }, label: 'Buy', screen: 'Checkout' });
});

test('キャンセルは null（reject しない）', async () => {
  pick.mockResolvedValue(null);
  await expect(pickTarget()).resolves.toBeNull();
});

test('不正な戻り値は invalid_target', async () => {
  pick.mockResolvedValue({ label: 'only label', rect: { x: 0, y: 0, w: 1, h: 1 } });
  await expect(pickTarget()).rejects.toMatchObject({ code: 'invalid_target' });
});

test('pick 成功後はタイムアウト用タイマーが残らない', async () => {
  jest.useFakeTimers();
  pick.mockResolvedValue({ id: 'a' });
  await pickTarget();
  expect(jest.getTimerCount()).toBe(0);
  jest.useRealTimers();
});

test('pick 成功後に 10 分進めても cancelPick は呼ばれない', async () => {
  jest.useFakeTimers();
  pick.mockResolvedValue({ id: 'a' });
  await pickTarget();
  cancel.mockClear();
  await jest.advanceTimersByTimeAsync(PICK_TARGET_MAX_WAIT_MS);
  expect(cancel).not.toHaveBeenCalled();
  jest.useRealTimers();
});

test('ネイティブが未決着のままだとタイムアウト後に picking が解除され再実行できる', async () => {
  jest.useFakeTimers();
  pick.mockReturnValue(new Promise(() => {}));
  const first = pickTarget();
  const second = jest.advanceTimersByTimeAsync(PICK_TARGET_MAX_WAIT_MS);
  await expect(first).rejects.toMatchObject({ code: 'native_error', message: 'Target pick timed out' });
  await second;
  expect(cancel).toHaveBeenCalled();
  pick.mockResolvedValue(null);
  await expect(pickTarget()).resolves.toBeNull();
  jest.useRealTimers();
});

test('二重起動は already_picking、完了後は再実行できる', async () => {
  let resolve!: (v: unknown) => void;
  pick.mockReturnValueOnce(new Promise((r) => { resolve = r; }));
  const first = pickTarget();
  await expect(pickTarget()).rejects.toMatchObject({ code: 'already_picking' });
  await expect(pickTarget()).rejects.toBeInstanceOf(FeedpulsePickError);
  resolve(null);
  await first;
  pick.mockResolvedValue(null);
  await expect(pickTarget()).resolves.toBeNull();
});

test('native エラーは native_error', async () => {
  pick.mockRejectedValue(new Error('boom'));
  await expect(pickTarget()).rejects.toMatchObject({ code: 'native_error', message: 'boom' });
});

test.each(['invalid_options', 'pick_failed'])('native の %s 拒否は native_error で伝わる', async (code) => {
  pick.mockRejectedValue(Object.assign(new Error('bad options'), { code }));
  await expect(pickTarget()).rejects.toMatchObject({ code: 'native_error', message: 'bad options' });
  pick.mockResolvedValue(null);
  await expect(pickTarget()).resolves.toBeNull();
});

test('web 等は unavailable', async () => {
  os = 'web';
  await expect(pickTarget()).rejects.toMatchObject({ code: 'unavailable' });
});

test('cancelPickTarget はネイティブへ委譲', () => {
  cancelPickTarget();
  expect(cancel).toHaveBeenCalled();
});

describe('sanitizeTarget (web の context.ts と同一規則)', () => {
  test('制御文字除去・label は 200 に切り詰め・NaN rect は捨てる', () => {
    const t = sanitizeTarget({ id: 'a\u0000b', label: 'x'.repeat(500), rect: { x: NaN, y: 0, w: 1, h: 1 } });
    expect(t?.id).toBe('ab');
    expect(t?.label?.length).toBe(200);
    expect(t?.rect).toBeUndefined();
  });
  test('rect: 負の w/h・絶対値超過は捨てる', () => {
    expect(sanitizeTarget({ id: 'a', rect: { x: 0, y: 0, w: -1, h: 1 } })?.rect).toBeUndefined();
    expect(sanitizeTarget({ id: 'a', rect: { x: 2e6, y: 0, w: 1, h: 1 } })?.rect).toBeUndefined();
    expect(sanitizeTarget({ id: 'a', rect: { x: -5, y: 0, w: 0, h: 1 } })?.rect).toEqual({ x: -5, y: 0, w: 0, h: 1 });
  });
  test('id / path 無しは null（rect のみも不可）', () => {
    expect(sanitizeTarget({ rect: { x: 0, y: 0, w: 1, h: 1 } })).toBeNull();
    expect(sanitizeTarget({ path: 'View/Text' })).toEqual({ platform: 'react-native', path: 'View/Text' });
  });
  test('id 超過 (129) / 型違いは null', () => {
    expect(sanitizeTarget({ id: 'x'.repeat(129) })).toBeNull();
    expect(sanitizeTarget({ id: 'x'.repeat(128) })?.id).toHaveLength(128);
    expect(sanitizeTarget({ id: 123 })).toBeNull();
    expect(sanitizeTarget('x')).toBeNull();
  });
  test('id 超過は id だけ送らず、path があれば他の項目は残す', () => {
    const rect = { x: 1, y: 2, w: 3, h: 4 };
    const t = sanitizeTarget({ id: 'x'.repeat(129), path: 'View/Text', screen: 'Checkout', label: 'Buy', rect });
    expect(t).toEqual({ platform: 'react-native', path: 'View/Text', screen: 'Checkout', label: 'Buy', rect });
    expect(t).not.toHaveProperty('id');
  });
  test('id の型違い・path 超過は target ごと null', () => {
    expect(sanitizeTarget({ id: 123, path: 'View/Text' })).toBeNull();
    expect(sanitizeTarget({ id: 'a', path: 'x'.repeat(513) })).toBeNull();
  });
  test('screen: http/https 以外の scheme 付きは screen だけ捨てて target は残す', () => {
    expect(sanitizeTarget({ id: 'a', screen: 'Settings:Profile' })).toEqual({ platform: 'react-native', id: 'a' });
    expect(sanitizeTarget({ id: 'a', screen: 'myapp://home' })?.screen).toBeUndefined();
    expect(sanitizeTarget({ id: 'a', screen: 'https://example.com/x' })?.screen).toBe('https://example.com/x');
    expect(sanitizeTarget({ id: 'a', screen: 'Settings' })?.screen).toBe('Settings');
    expect(sanitizeTarget({ id: 'a', screen: 'x'.repeat(513) })?.screen).toBeUndefined();
  });
  test('URL 形の screen は切らず、2048 を超えると省く', () => {
    for (const prefix of ['/', 'https://example.com/', 'HTTP://example.com/']) {
      const exact = prefix + 'a'.repeat(2048 - prefix.length);
      expect(sanitizeTarget({ id: 'a', screen: exact })?.screen).toBe(exact);
      expect(sanitizeTarget({ id: 'a', screen: `${exact}a` })).toEqual({ platform: 'react-native', id: 'a' });
    }
  });
  test('platform は react-native に上書き', () => {
    expect(sanitizeTarget({ platform: 'ios', id: 'a' })?.platform).toBe('react-native');
  });
});

test('native が返す unavailable / already_picking の code をそのまま伝える', async () => {
  for (const code of ['unavailable', 'already_picking'] as const) {
    pick.mockRejectedValue(Object.assign(new Error('x'), { code }));
    await expect(pickTarget()).rejects.toMatchObject({ code });
  }
});

test('options.screen もサニタイズする（制御文字除去・trim・512 上限・http/https 以外の scheme 除外）', async () => {
  pick.mockResolvedValue({ id: 'a' });
  expect((await pickTarget({ screen: ' Che\u0000ckout ' }))?.screen).toBe('Checkout');
  expect((await pickTarget({ screen: 'Settings:Profile' }))?.screen).toBeUndefined();
  expect((await pickTarget({ screen: 'x'.repeat(513) }))?.screen).toBeUndefined();
  expect((await pickTarget({ screen: 'https://x.test/a' }))?.screen).toBe('https://x.test/a');
});

test('ネイティブが切った URL 形の options.screen は切る前の値に戻す', async () => {
  const url = `https://example.com/${'a'.repeat(600)}`;
  pick.mockResolvedValue({ id: 'a', screen: url.slice(0, 512) });
  expect((await pickTarget({ screen: url }))?.screen).toBe(url);
  const tooLong = `https://example.com/${'a'.repeat(2048)}`;
  pick.mockResolvedValue({ id: 'a', screen: tooLong.slice(0, 512) });
  expect((await pickTarget({ screen: tooLong }))?.screen).toBeUndefined();
  pick.mockResolvedValue({ id: 'a', screen: 'https://example.com/' });
  expect((await pickTarget({ screen: url }))?.screen).toBe('https://example.com/');
  pick.mockResolvedValue({ id: 'a', screen: 'https://web.example/page' });
  expect((await pickTarget({ screen: url }))?.screen).toBe('https://web.example/page');
});

test('ネイティブが空白・制御文字を整えてから切った URL 形の options.screen も切る前の値に戻す', async () => {
  const url = `https://example.com/a  b\tc\u0085d/${'e'.repeat(600)}`;
  for (const normalized of [
    url.replace(/[\s\u0085]+/g, ' '), // Android: 空白類を 1 つに畳む
    url.replace(/[\t\u0085]/g, ''), // iOS: 制御文字を除く
  ]) {
    pick.mockResolvedValue({ id: 'a', screen: normalized.slice(0, 512) });
    expect((await pickTarget({ screen: url }))?.screen).toBe(url.replace(/\t/g, ''));
  }
});

test('options.screen の前方部分ではない長い URL はネイティブの値を残す', async () => {
  const native = `https://web.example/${'w'.repeat(600)}`.slice(0, 512);
  pick.mockResolvedValue({ id: 'a', screen: native });
  expect((await pickTarget({ screen: `https://example.com/${'e'.repeat(600)}` }))?.screen).toBe(native);
});
