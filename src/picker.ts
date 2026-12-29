import { Platform } from 'react-native';
import { getNativePicker } from './NativeFeedpulsePicker';
import { FeedpulseTarget, LABEL_PREFERRED_LENGTH, sanitizeTarget, TARGET_LIMITS, urlScreen } from './target';

export type PickErrorCode = 'unavailable' | 'already_picking' | 'invalid_target' | 'native_error';

export class FeedpulsePickError extends Error {
  constructor(public readonly code: PickErrorCode, message: string) {
    super(message);
    this.name = 'FeedpulsePickError';
  }
}

export interface PickTargetOptions {
  /** 画面名。未指定ならネイティブ側の自動取得（現在の ViewController / Activity 名）。 */
  screen?: string;
}

let picking = false;

/** ネイティブが resolve/reject しないときの上限。テストでは fake timer と併用する。 */
export const PICK_TARGET_MAX_WAIT_MS = 10 * 60 * 1000;

function startPickTargetTimeout(ms: number): { promise: Promise<never>; cancel: () => void } {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const promise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      getNativePicker()?.cancelPick();
      reject(new FeedpulsePickError('native_error', 'Target pick timed out'));
    }, ms);
  });
  return {
    promise,
    cancel: () => {
      if (timer !== undefined) clearTimeout(timer);
    },
  };
}

const comparable = (s: string): string => s.replace(/[\s\u0000-\u001f\u007f-\u009f]/g, '');

/**
 * 画面上の要素をタップで選ばせ、`target` を返す。UI は持たない。
 * - キャンセル時は reject せず null。
 * - `testID` は iOS で accessibilityIdentifier、Android で View tag に入り、`target.id` になる。
 */
export async function pickTarget(options: PickTargetOptions = {}): Promise<FeedpulseTarget | null> {
  const native = Platform.OS === 'ios' || Platform.OS === 'android' ? getNativePicker() : null;
  if (!native) {
    throw new FeedpulsePickError('unavailable', 'Feedpulse native picker is not linked on this platform');
  }
  if (picking) {
    throw new FeedpulsePickError('already_picking', 'A target pick is already in progress');
  }
  picking = true;
  let cancelPickTimeout: (() => void) | undefined;
  try {
    const timeout = startPickTargetTimeout(PICK_TARGET_MAX_WAIT_MS);
    cancelPickTimeout = timeout.cancel;
    const raw = await Promise.race([
      native.pickTarget({ screen: options.screen, labelMaxLength: LABEL_PREFERRED_LENGTH }),
      timeout.promise,
    ]);
    if (raw == null) return null;
    const target = sanitizeTarget(raw);
    if (!target) throw new FeedpulsePickError('invalid_target', 'Native picker returned an unusable target');
    const screen = sanitizeTarget({ id: 'x', screen: options.screen })?.screen;
    // 依存するネイティブ SDK は URL 形の screen を 512 で切ることがあり、server のマスクが当たらなくなる。
    // 切られた可能性がある値（options.screen の前方部分で、長さが 512 付近）は使わず、元の値にする（上限超過なら省く）。
    // ネイティブは切る前に空白を畳み制御文字を除くことがあるので、前方部分の比較は空白と制御文字を無視する。
    // 書記素やサロゲートペアを割らずに切ると 512 より少し短くなるので、余裕を持たせる。
    const requested = urlScreen(options.screen);
    const truncated =
      requested !== undefined &&
      requested.length > TARGET_LIMITS.screen &&
      target.screen !== undefined &&
      target.screen.length >= TARGET_LIMITS.screen - 16 &&
      comparable(requested).startsWith(comparable(target.screen));
    if (truncated) delete target.screen;
    if (!target.screen && screen) target.screen = screen;
    return target;
  } catch (e) {
    if (e instanceof FeedpulsePickError) throw e;
    const code = (e as { code?: unknown } | null)?.code;
    const message = e instanceof Error ? e.message : String(e);
    if (code === 'unavailable' || code === 'already_picking') throw new FeedpulsePickError(code, message);
    throw new FeedpulsePickError('native_error', message);
  } finally {
    cancelPickTimeout?.();
    picking = false;
  }
}

/** 実行中のピッカーをキャンセルする。pickTarget は null で解決する。 */
export function cancelPickTarget(): void {
  getNativePicker()?.cancelPick();
}
