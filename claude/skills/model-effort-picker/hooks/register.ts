import type { EngineInterface, Register } from 'claude-code'

const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'] as const
type Effort = (typeof EFFORTS)[number]
/** effort が無いのは、組織が model だけを決めとるとき */
type Target = { model: string; effort?: Effort }

const toEffort = (value: unknown): Effort | undefined =>
  EFFORTS.find(effort => effort === value)

// 別名(opus)と正式な ID(claude-opus-5-6)のどっちで書かれとっても比べる
const isSameModel = (a: string, b: string): boolean => {
  const [x, y] = [a, b].map(id => id.toLowerCase().replace(/\[.*\]$/, ''))

  return (
    x === y ||
    (!x!.startsWith('claude-') && y!.includes(x!)) ||
    (!y!.startsWith('claude-') && x!.includes(y!))
  )
}

// 管理者コンソールで決めた組織の既定。Claude Code が起動時に取ってきて、
// ~/.claude.json に置いとる(内部の形式なので、変わったら「無し」になる)
const readConsoleDefault = async (
  $: EngineInterface,
): Promise<Target | null> => {
  const dir =
    (await $.env.get('CLAUDE_CONFIG_DIR')) || (await $.env.get('HOME'))
  const config = JSON.parse(await $.fs.read(`${dir}/.claude.json`))
  const org = config.orgModelDefaultCache
  const current = config.oauthAccount?.organizationUuid

  // 前にログインしとった別の組織の値は使わん
  if (
    typeof org?.name !== 'string' ||
    (org.orgUuid && current && org.orgUuid !== current)
  ) {
    return null
  }

  return { model: org.name, effort: toEffort(org.default_effort_level) }
}

// 組織の既定。managed settings に model があれば、そっちが優先
const readOrgDefault = async ($: EngineInterface): Promise<Target | null> => {
  const policy = (await $.settings.read({ source: 'policy' })) as {
    model?: unknown
    effortLevel?: unknown
    modelSettings?: Record<string, { effortLevel?: unknown } | undefined>
  }
  const { model } = policy

  if (typeof model !== 'string') {
    return readConsoleDefault($)
  }

  const perModel = Object.entries(policy.modelSettings ?? {}).find(([id]) =>
    isSameModel(id, model),
  )?.[1]

  return {
    model,
    effort: toEffort(perModel?.effortLevel ?? policy.effortLevel),
  }
}

// 開始画面の picker は mod から変えられへんので、2 つの既定を互いに入れ替える。
// こうしとくと、開始画面で自分の既定を選べば組織の既定で始められる
const swap = (
  org: Target,
  user: Target,
  model: string,
  effort: unknown,
): Target | null => {
  const is = (target: Target) =>
    isSameModel(target.model, model) &&
    (target.effort === undefined || target.effort === effort)

  return is(org) ? user : is(user) ? org : null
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
    if (to.effort) {
      await $.command.run({ command: 'effort', args: to.effort })
    }
    await settle($)
  } catch (error) {
    $.ui.toast(`picker を ${to.model} に合わせられませんでした`)
    $.ui.log(`model-effort-picker: 同期に失敗: ${error}`, { to: 'debug' })
  } finally {
    isSyncing = false
  }
}

export const register: Register = (on, options) => {
  const user: Target = {
    model: String(options.model || 'sonnet'),
    effort: toEffort(options.effort) ?? 'medium',
  }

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
        // 組織の既定が無ければ、何も入れ替えへん
        const org = await readOrgDefault($)
        const to = org && swap(org, user, e.model, e.effort)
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

    if (!pending) {
      return yield* next(e)
    }

    const { model, effort = e.effort } = pending.to

    return yield* next({ ...e, model, effort })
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
