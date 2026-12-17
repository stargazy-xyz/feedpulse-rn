/**
 * `context.auto.target` の型とサニタイズ。
 * スキーマの正本は stargazy-xyz/feedpulse-web (packages/shared/src/context.ts)。
 * 上限値は web の packages/shared/src/context.ts (MAX_TARGET_ID 等) と一致させる。
 * サーバーは超過時に target ごと捨てるので、SDK 側で事前に整える。
 */
export type TargetPlatform = 'web' | 'ios' | 'android' | 'flutter' | 'react-native';

export interface TargetRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface FeedpulseTarget {
  platform: TargetPlatform;
  screen?: string;
  /** 明示 ID（RN では testID / nativeID / feedpulseId）。優先して使われる。 */
  id?: string;
  /** 自動取得パス（補助）。 */
  path?: string;
  rect?: TargetRect;
  /** テキスト / accessibility label の先頭のみ。 */
  label?: string;
}

export const TARGET_LIMITS = {
  screen: 512,
  /** URL 形（http(s):// か / 始まり）の screen。server がマスク後に screen の長さへ切る。 */
  urlScreen: 2048,
  id: 128,
  path: 512,
  label: 200,
  rectAbs: 1_000_000,
} as const;

/** ネイティブへ渡す label の既定の切り詰め長（サーバー上限より短く、先頭のみ）。 */
export const LABEL_PREFERRED_LENGTH = 80;

const CONTROL_CHARS = /[\u0000-\u001f\u007f-\u009f]/g;

/** 制御文字除去→trim。truncate=true なら max (UTF-16 長) まで切る。false で超過なら null（サーバーは捨てる）。 */
function str(v: unknown, max: number, truncate = false): string | undefined | null {
  if (v === undefined || v === null) return undefined;
  if (typeof v !== 'string') return null;
  let s = v.replace(CONTROL_CHARS, '').trim();
  if (s.length > max) {
    if (!truncate) return null;
    let out = '';
    for (const ch of s) {
      if (out.length + ch.length > max) break;
      out += ch;
    }
    s = out.trim();
  }
  return s === '' ? undefined : s;
}

/** web の targetScreenSchemeForbidden と同じ。http / https 以外の scheme 付き（例 `Settings:Profile`）は server が target ごと捨てる。 */
function screenSchemeForbidden(s: string): boolean {
  const m = /^([A-Za-z][A-Za-z0-9+.-]*):/.exec(s);
  if (!m) return false;
  const scheme = m[1]!.toLowerCase();
  return scheme !== 'http' && scheme !== 'https';
}

const SERVER_CONTROL_CHARS = /[\u0000-\u001f\u007f]/g;
const URL_SHAPE = /^(\/|https?:\/\/)/i;

/** server の sanitizeTargetScreen が URL 形と判定する値（server と同じく整形して判定する）。 */
export function urlScreen(v: unknown): string | undefined {
  if (typeof v !== 'string') return undefined;
  const s = v.replace(SERVER_CONTROL_CHARS, '').trim();
  return URL_SHAPE.test(s) ? s : undefined;
}

/**
 * URL 形は server がセグメント数の一致でマスクしてから切るので切らずに返し、urlScreen 超過は省く。
 * それ以外は screen 超過と http / https 以外の scheme 付きを省く。
 */
function screenValue(v: unknown): string | undefined {
  const url = urlScreen(v);
  if (url !== undefined) return url.length <= TARGET_LIMITS.urlScreen ? url : undefined;
  const s = str(v, TARGET_LIMITS.screen);
  return s && !screenSchemeForbidden(s) ? s : undefined;
}

function rect(v: unknown): TargetRect | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const r = v as Record<string, unknown>;
  const out: number[] = [];
  for (const k of ['x', 'y', 'w', 'h']) {
    const n = r[k];
    if (typeof n !== 'number' || !Number.isFinite(n) || Math.abs(n) > TARGET_LIMITS.rectAbs) return undefined;
    if ((k === 'w' || k === 'h') && n < 0) return undefined;
    out.push(n);
  }
  return { x: out[0], y: out[1], w: out[2], h: out[3] };
}

/**
 * ネイティブから返った値をサーバーの target の形に整える。
 * `platform` は常に 'react-native' で上書きする。
 * 上限を超える id は省いて残りを返す。id と path のどちらも無ければ null。
 */
export function sanitizeTarget(raw: unknown): FeedpulseTarget | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const target: FeedpulseTarget = { platform: 'react-native' };
  const screen = screenValue(r.screen);
  // 上限超過の id は id だけを送らない（切り詰めると別の ID と衝突しうる）。
  const fullId = str(r.id, Number.POSITIVE_INFINITY);
  const id = fullId && fullId.length > TARGET_LIMITS.id ? undefined : fullId;
  const path = str(r.path, TARGET_LIMITS.path);
  const label = str(r.label, TARGET_LIMITS.label, true);
  // id の型違い、path の上限超過・型違いはサーバーが target ごと捨てるので null。screen は上限超過・型違い・http/https 以外の scheme 付きなら欠落扱いで続行（screenValue）。
  if (id === null || path === null) return null;
  if (!id && !path) return null;
  if (screen) target.screen = screen;
  if (id) target.id = id;
  if (path) target.path = path;
  const rc = rect(r.rect);
  if (rc) target.rect = rc;
  if (label) target.label = label;
  return target;
}
