import type { EngineInterface, Register } from 'claude-code'

type Target = { model: 'opus' | 'sonnet'; effort: 'low' | 'medium' }

const ORG_DEFAULT: Target = { model: 'opus', effort: 'low' }
const USER_DEFAULT: Target = { model: 'sonnet', effort: 'medium' }

// 開始画面の picker は mod から変えられへんので、2 つの既定を互いに入れ替える。
// こうしとくと、開始画面で sonnet / medium を選べば opus / low で始められる
const swap = (model: string, effort: unknown): Target | null => {
  const is = (target: Target) =>
    model.includes(target.model) && effort === target.effort

  return is(ORG_DEFAULT) ? USER_DEFAULT : is(USER_DEFAULT) ? ORG_DEFAULT : null
}

const storeKey = (session: string) => `settled:${session}`

// 入れ替え中の値。from は入れ替える前に picker が指しとった値
let pending: { from: string; to: Target } | undefined
// true になったら、純正 picker の値をそのまま使う
let isSettled = false
let isSyncing = false
let marked: string | undefined

// 再開したときや reload のあとに、もう一度入れ替えへんように覚えとく
const settle = async ($: EngineInterface) => {
  isSettled = true
  pending = undefined
  const session = await $.session.id()

  if (marked !== session) {
    await $.store.set(storeKey(session), true)
    marked = session
  }
}

const sync = async ($: EngineInterface, to: Target) => {
  isSyncing = true
  try {
    await $.command.run({ command: 'model', args: to.model })
    await $.command.run({ command: 'effort', args: to.effort })
    await settle($)
  } catch (error) {
    $.ui.toast(`picker を ${to.model} / ${to.effort} に合わせられませんでした`)
    $.ui.log(`model-effort-picker: 同期に失敗: ${error}`, { to: 'debug' })
  } finally {
    isSyncing = false
  }
}

export const register: Register = on => {
  on('turn.step', async function* ($, e, next) {
    // subagent は対象外
    if (e.agentId !== undefined) {
      return yield* next(e)
    }

    const from = `${e.model}/${e.effort}`

    try {
      if (!isSettled && !pending) {
        isSettled = (await $.store.get(storeKey(await $.session.id()))) === true
      }

      if (!isSettled && !pending) {
        const to = swap(e.model, e.effort)
        pending = to ? { from, to } : undefined
      }

      // 既定の組やない、または途中で picker を変えた → 本人の選択に従う
      if (pending?.from !== from && !isSyncing) {
        await settle($)
      }
    } catch (error) {
      $.ui.log(`model-effort-picker: 状態の読み書きに失敗: ${error}`, {
        to: 'debug',
      })
    }

    return yield* next(pending ? { ...e, ...pending.to } : e)
  })

  on('turn.complete', async ($, e, next) => {
    const result = await next(e)

    // 画面の無い実行(claude -p など)では、出力を汚さんように入れ替えだけ続ける
    if (
      e.agentId === undefined &&
      pending &&
      !isSyncing &&
      (await $.session.surfaces()).length > 0
    ) {
      // コマンドはターンの終わりを待って走るので、await すると詰まる
      void sync($, pending.to)
    }

    return result
  })
}
