import { assign, setup } from 'xstate';
import type { AppUiState, ConfirmReturn, PersistedUiState } from './types';

/**
 * 顶层游戏流程状态机（XState v5）。
 * - 状态只负责“现在允许哪种界面/输入”，经营数据在 GameData 中单独演进。
 * - 所有浮层切换必须通过这里的事件完成，避免 UI 状态散落成布尔变量。
 */
export interface AppContext {
  returnTo: ConfirmReturn;
}

export type AppEvent =
  | { type: 'HYDRATE'; mode: PersistedUiState }
  | { type: 'START' }
  | { type: 'PAUSE' }
  | { type: 'RESUME' }
  | { type: 'OPEN_CHECKOUT' }
  | { type: 'CLOSE_CHECKOUT' }
  | { type: 'CHECKOUT_DONE' }
  | { type: 'DAY_ENDED' }
  | { type: 'OPEN_NOTEBOOK' }
  | { type: 'REQUEST_AD' }
  | { type: 'AD_FINISHED' }
  | { type: 'NEXT_DAY' }
  | { type: 'SHOW_COMPLETE' }
  | { type: 'ASK_RESTART'; from: ConfirmReturn }
  | { type: 'CONFIRM_RESTART' }
  | { type: 'CANCEL_RESTART' };

export const appMachine = setup({
  types: {
    context: {} as AppContext,
    events: {} as AppEvent,
  },
  actions: {
    rememberReturn: assign({
      returnTo: ({ event }) => (event.type === 'ASK_RESTART' ? event.from : 'paused'),
    }),
  },
}).createMachine({
  id: 'bellceo-app',
  initial: 'loading',
  context: { returnTo: 'paused' },
  states: {
    loading: {
      on: {
        HYDRATE: [
          { target: 'title', guard: ({ event }) => event.mode === 'title' },
          { target: 'playing', guard: ({ event }) => event.mode === 'playing' },
          { target: 'settlement', guard: ({ event }) => event.mode === 'settlement' },
          { target: 'notebook', guard: ({ event }) => event.mode === 'notebook' },
          { target: 'complete', guard: ({ event }) => event.mode === 'complete' },
        ],
      },
    },
    title: {
      on: { START: 'playing' },
    },
    playing: {
      on: {
        PAUSE: 'paused',
        OPEN_CHECKOUT: 'checkout',
        DAY_ENDED: 'settlement',
      },
    },
    paused: {
      on: {
        RESUME: 'playing',
        DAY_ENDED: 'settlement',
        ASK_RESTART: { target: 'confirm', actions: 'rememberReturn' },
      },
    },
    checkout: {
      on: {
        CLOSE_CHECKOUT: 'playing',
        CHECKOUT_DONE: 'playing',
      },
    },
    settlement: {
      on: { OPEN_NOTEBOOK: 'notebook' },
    },
    notebook: {
      on: {
        REQUEST_AD: 'ad',
        AD_FINISHED: 'notebook',
        NEXT_DAY: 'playing',
        SHOW_COMPLETE: 'complete',
        ASK_RESTART: { target: 'confirm', actions: 'rememberReturn' },
      },
    },
    ad: {
      on: { AD_FINISHED: 'notebook' },
    },
    complete: {
      on: {
        NEXT_DAY: 'playing',
        ASK_RESTART: { target: 'confirm', actions: 'rememberReturn' },
      },
    },
    confirm: {
      on: {
        CONFIRM_RESTART: 'title',
        CANCEL_RESTART: [
          { target: 'paused', guard: ({ context }) => context.returnTo === 'paused' },
          { target: 'notebook', guard: ({ context }) => context.returnTo === 'notebook' },
          { target: 'complete', guard: ({ context }) => context.returnTo === 'complete' },
        ],
      },
    },
  },
});

export function readableUiState(value: unknown): AppUiState {
  // 本状态机只有简单字符串状态，不含并行/复合子状态。
  const known: AppUiState[] = ['loading', 'title', 'playing', 'paused', 'checkout', 'settlement', 'notebook', 'ad', 'complete', 'confirm'];
  return typeof value === 'string' && (known as string[]).includes(value) ? (value as AppUiState) : 'loading';
}
