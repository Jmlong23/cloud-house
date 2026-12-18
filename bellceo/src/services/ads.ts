/**
 * TapTap H5 激励视频适配层。
 * - H5 小游戏通过 window.tap.createRewardedVideoAd({}) 创建（无需 adUnitId）。
 * - 只有 onClose 的 isEnded === true 才算完成观看；中途关闭/无填充/出错不发奖。
 * - 本地浏览器没有 tap 对象时，由 App 使用显式的“本地演示广告”流程。
 */

interface TapRewardedAd {
  load?: () => Promise<void>;
  show: () => Promise<void>;
  onClose?: (cb: (res?: { isEnded?: boolean }) => void) => void;
  onError?: (cb: (err: { errCode?: number | string; errno?: number | string; errMsg?: string }) => void) => void;
}

interface TapSdk {
  createRewardedVideoAd?: (options?: { orientation?: 'landscape' | 'portrait' }) => TapRewardedAd;
}

declare global {
  interface Window { tap?: TapSdk; }
}

export interface RewardedAdResult {
  ended: boolean;
  error?: 'cancelled' | 'unavailable' | 'failed';
  /** 已统一转为数字，便于跨 iOS / Android 处理。 */
  code?: number;
}

let pending: ((result: RewardedAdResult) => void) | null = null;
let instance: TapRewardedAd | null = null;

export function hasTapRewardedAd(): boolean {
  return typeof window !== 'undefined' && typeof window.tap?.createRewardedVideoAd === 'function';
}

function finish(result: RewardedAdResult): void {
  const resolve = pending;
  pending = null;
  if (resolve) resolve(result);
}

function ensureInstance(): TapRewardedAd | null {
  if (instance) return instance;
  if (!hasTapRewardedAd()) return null;
  try {
    const orientation = window.innerHeight > window.innerWidth ? 'portrait' : 'landscape';
    instance = window.tap!.createRewardedVideoAd!({ orientation });
    instance.onClose?.((res) => {
      if (res && res.isEnded === true) finish({ ended: true });
      else finish({ ended: false, error: 'cancelled' });
    });
    instance.onError?.((err) => {
      const raw = err?.errCode ?? err?.errno;
      finish({ ended: false, error: 'unavailable', code: raw == null ? undefined : Number(raw) });
    });
    return instance;
  } catch {
    return null;
  }
}

export function showTapRewardedAd(): Promise<RewardedAdResult> {
  return new Promise((resolve) => {
    if (pending) { resolve({ ended: false, error: 'unavailable' }); return; }
    pending = resolve;
    const ad = ensureInstance();
    if (!ad) { finish({ ended: false, error: 'unavailable' }); return; }
    try {
      // 先 load 再 show；load 不可用或失败时仍给 show 一次机会，但上报失败则静默降级。
      const chain = typeof ad.load === 'function'
        ? Promise.resolve(ad.load()).then(() => ad.show())
        : Promise.resolve(ad.show());
      chain.catch(() => finish({ ended: false, error: 'unavailable' }));
    } catch {
      finish({ ended: false, error: 'unavailable' });
    }
  });
}
