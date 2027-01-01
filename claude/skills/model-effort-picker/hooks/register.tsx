import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type {
  Catalog,
  Choice,
  Effort,
  ModelInfo,
  PickerProps,
  Sent,
} from '../types'

/** effort が無いのは、組織が model だけを決めとるとき */
type Target = { model: string; effort?: Effort }

const EFFORTS: readonly Effort[] = ['low', 'medium', 'high', 'xhigh', 'max']
// 純正の picker に合わせた日本語表記
const LABEL: Record<Effort, string> = {
  low: '低',
  medium: '中',
  high: '高',
  xhigh: '超高',
  max: '最大',
}
// 選んだ値はセッションごとに保存する。新しいセッションへは引き継がん
const storeKey = (session: string) => `choice:${session}`

// モデル一覧が読めへんときの代役
const FALLBACK: Catalog = {
  isFallback: true,
  models: ['sonnet', 'opus', 'haiku'].map(id => ({
    id,
    name: id[0]!.toUpperCase() + id.slice(1),
    section: 'main',
    efforts: [...EFFORTS],
  })),
}

const picked = atom(
  { plugin: 'model-effort-picker', key: 'picked' } as const,
  null,
)
const sent = atom({ plugin: 'model-effort-picker', key: 'sent' } as const, null)
const catalog = atom(
  { plugin: 'model-effort-picker', key: 'catalog' } as const,
  null,
)
const isOpen = atom(
  { plugin: 'model-effort-picker', key: 'isOpen' } as const,
  false,
)
const isMore = atom(
  { plugin: 'model-effort-picker', key: 'isMore' } as const,
  false,
)

type RawModel = {
  id?: unknown
  name?: unknown
  section?: unknown
  disabled?: unknown
  runtime?: { effort_levels?: unknown }
}

const toModel = (raw: RawModel): ModelInfo | null => {
  const { id, name, section, disabled } = raw

  if (typeof id !== 'string' || typeof name !== 'string' || disabled) {
    return null
  }

  if (section !== 'main' && section !== 'overflow') {
    return null
  }

  const levels = raw.runtime?.effort_levels

  return {
    id,
    name,
    section,
    efforts: Array.isArray(levels)
      ? EFFORTS.filter(effort => levels.includes(effort))
      : [],
  }
}

// Claude Code が手元に持っとるモデル一覧(内部ファイル)を読む。
// 形が変わっとっても差し替えは止めたないので、失敗は全部 FALLBACK にする。
const loadCatalog = async (
  $: EngineInterface,
  surface?: string | null,
): Promise<Catalog> => {
  try {
    const dir = `${await $.env.get('HOME')}/.claude/cache/model-catalog`
    const names = (await $.fs.list(dir))
      .map(entry => entry.name)
      .filter(name => name.endsWith('.json'))
    const suffix = surface === 'desktop' ? '-ccd.json' : '-cc.json'
    const matched = names.filter(name => name.endsWith(suffix))
    let newest: { at: number; models: ModelInfo[] } | undefined

    for (const name of matched.length > 0 ? matched : names) {
      try {
        const data = JSON.parse(await $.fs.read(`${dir}/${name}`))
        const at = Number(data.fetchedAt) || 0
        const models = (data.catalog.config.models as RawModel[])
          .map(toModel)
          .filter(model => model !== null)

        if (models.length > 0 && (!newest || at > newest.at)) {
          newest = { at, models }
        }
      } catch {
        // 壊れたファイルは飛ばす
      }
    }

    return newest ? { models: newest.models, isFallback: false } : FALLBACK
  } catch {
    return FALLBACK
  }
}

const getCatalog = async ($: EngineInterface): Promise<Catalog> =>
  (await read($, catalog)) ?? (await loadCatalog($))

const mainOf = (list: Catalog, family: string): ModelInfo | undefined =>
  list.models.find(m => m.section === 'main' && m.id.includes(family))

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

// 組織の既定。managed settings に model が無ければ null
const readOrgDefault = async ($: EngineInterface): Promise<Target | null> => {
  const policy = (await $.settings.read({ source: 'policy' })) as {
    model?: unknown
    effortLevel?: unknown
    modelSettings?: Record<string, { effortLevel?: unknown } | undefined>
  }
  const { model } = policy

  if (typeof model !== 'string') {
    return null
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

// 入れ替え先。組織の既定が無いときや、どちらの組でもないときは null(そのまま送る)
const swapped = (
  list: Catalog,
  org: Target | null,
  user: Target,
  model: string,
  effort: unknown,
): Choice | null => {
  const to = org && swap(org, user, model, effort)

  if (!to) {
    return null
  }

  // 別名(sonnet など)は、チップやマス目と比べられるように ID にする
  const id = /^(sonnet|opus|haiku)$/.test(to.model)
    ? mainOf(list, to.model)?.id
    : undefined

  return {
    model: id ?? to.model,
    effort: to.effort ?? toEffort(effort) ?? null,
  }
}

// まだ一度も送ってへんときの表示用。effort は読めんので、既定の組やと仮定する
const expected = async (
  $: EngineInterface,
  list: Catalog,
  user: Target,
): Promise<Choice> => {
  const model = await $.session.model()
  const org = await readOrgDefault($)
  const effort = isSameModel(user.model, model) ? user.effort : org?.effort

  return (
    swapped(list, org, user, model, effort) ?? { model, effort: null }
  )
}

// 画面に出す値: 選択中の値 → 直近に送った値 → これから送るはずの値
const shown = async (
  $: EngineInterface,
  list: Catalog,
  user: Target,
  choice: Choice | null,
  last: Sent | null,
): Promise<Choice> => choice ?? last ?? expected($, list, user)

// 保存値が壊れてたり、一覧から消えとったりしたら「未選択」扱いにする
const resolve = (value: unknown, list: Catalog): Choice | null => {
  const { model, effort = null } = (value ?? {}) as Partial<Choice>

  if (typeof model !== 'string') {
    return null
  }

  // 昔の版が保存した別名(sonnet など)は、同じ系統の main に読み替える
  const info =
    list.models.find(m => m.id === model) ??
    (/^(sonnet|opus|haiku)$/.test(model) ? mainOf(list, model) : undefined)

  if (!info) {
    // 代役の一覧しかないときは、保存済みの ID をそのまま信じる
    const isKnownId = list.isFallback && model.startsWith('claude-')

    return isKnownId && (effort === null || EFFORTS.includes(effort))
      ? { model, effort }
      : null
  }

  if (info.efforts.length === 0) {
    return { model: info.id, effort: null }
  }

  return effort !== null && info.efforts.includes(effort)
    ? { model: info.id, effort }
    : null
}

const current = async (
  $: EngineInterface,
  list: Catalog,
): Promise<Choice | null> => {
  const session = await $.session.id()
  // state は描き直しのためにも必ず読む。id がちゃう値(/clear の前など)は使わん
  const held = await read($, picked)

  return resolve(
    held?.session === session
      ? held.choice
      : await $.store.get(storeKey(session)),
    list,
  )
}

const pick = async ($: EngineInterface, choice: Choice | null) => {
  const session = await $.session.id()
  await update($, picked, () => ({ session, choice }))
  // 前の送信記録が表示に残らんように消す
  await update($, sent, () => null)
  await update($, isOpen, () => false)
  await update($, isMore, () => false)

  if (choice) {
    await $.store.set(storeKey(session), choice)
  } else {
    await $.store.delete(storeKey(session))
  }
}

// チップの文言。送ったあとは実際に応答したモデルを出す
const chipLabel = (
  list: Catalog,
  active: Choice,
  last: Sent | null,
): string => {
  const nameOf = (id: string) => list.models.find(m => m.id === id)?.name ?? id
  const isSent = last?.model === active.model && last.effort === active.effort
  const answered = isSent ? last.answered : undefined
  const isOther = !!answered && !answered.includes(active.model)
  const name = nameOf(answered || active.model)
  const effort = active.effort ? ` · ${LABEL[active.effort]}` : ''

  return `${isOther ? '⚠ ' : ''}${name}${effort}`
}

export const register: Register = (on, options) => {
  const user: Target = {
    model: String(options.model || 'sonnet'),
    effort: toEffort(options.effort) ?? 'medium',
  }
  // ターン途中のクリックで表示と実際の送信がズレへんように、ターンごとに値を固定する
  let turn: { turnId: string; choice: Choice | null } | undefined

  on('session.start', async ($, e, next) => {
    const list = await loadCatalog($, e.surface)
    await update($, catalog, () => list)
    return next(e)
  })

  on('turn.step', async function* ($, e, next) {
    // subagent は対象外
    if (e.agentId !== undefined) {
      return yield* next(e)
    }

    // 読み書きに失敗しても入れ替えは効かせて、組織の既定(opus / low)には落とさない
    let list = FALLBACK
    let choice = turn?.turnId === e.turnId ? turn.choice : undefined
    try {
      list = await getCatalog($)
      if (choice === undefined) {
        choice = await current($, list)
      }
    } catch (error) {
      $.ui.log(`model-effort-picker: 選択値の読み込みに失敗: ${error}`)
    }

    turn = { turnId: e.turnId, choice: choice ?? null }

    // 一覧や保存値が読めへんくても入れ替えは効くように、別に読む
    let org: Target | null = null
    try {
      org = await readOrgDefault($)
    } catch (error) {
      $.ui.log(`model-effort-picker: 組織の既定の読み込みに失敗: ${error}`)
    }

    // null は差し替えなし
    const used = choice ?? swapped(list, org, user, e.model, e.effort)
    const logged: Choice = used ?? {
      model: e.model,
      effort: typeof e.effort === 'string' ? e.effort : null,
    }

    const record = async (answered?: string | null) => {
      try {
        await update($, sent, () => ({ ...logged, answered }))
      } catch (error) {
        $.ui.log(`model-effort-picker: 送信記録の保存に失敗: ${error}`)
      }
    }

    await record()
    const result = yield* next(
      used
        ? { ...e, model: used.model, ...(used.effort && { effort: used.effort }) }
        : e,
    )
    await record(result.usage?.model ?? null)

    return result
  })

  // ふだんは入力欄下の行に小さいチップだけ。
  // Desktop はこの行の中身を横一列に潰すので、マス目はここには置けへん
  on('ui.render', { component: 'SessionMode' }, async ($, e, next) => {
    const list = await getCatalog($)
    const last = await read($, sent)
    const choice = await current($, list)
    const active = await shown($, list, user, choice, last)
    const { Box, Button } = $.ui.resolve(e)

    return (
      <Box gap={1}>
        {await next(e)}
        <Button
          key="chip"
          plain
          label={chipLabel(list, active, last)}
          onPress={async () => {
            const fresh = await loadCatalog($, e.surface)
            await update($, catalog, () => fresh)
            await update($, isMore, () => false)
            await update($, isOpen, open => !open)
          }}
        />
      </Box>
    )
  })

  // マス目は幅 0 のセルから入力欄の上に浮かせる。周りのレイアウトは動かへん
  on('ui.render', { component: 'BesidePrompt' }, async ($, e, next) => {
    // このサイトを描くのは terminal と desktop だけ
    if (e.surface !== 'terminal' && e.surface !== 'desktop') {
      return next(e)
    }

    if (!(await read($, isOpen))) {
      return next(e)
    }

    const list = await getCatalog($)
    const choice = await current($, list)
    const active = await shown($, list, user, choice, await read($, sent))
    const more = await read($, isMore)
    const hasOverflow = list.models.some(m => m.section === 'overflow')
    const { Box, Client } = $.ui.resolve(e)

    const props: PickerProps = {
      // 枠と一番下の行のぶん、3 行空けとく
      rows: list.models
        .filter(m =>
          more
            ? m.section === 'overflow'
            : m.section === 'main' || m.id === active.model,
        )
        .slice(0, Math.max(1, e.props.floatRows - 3))
        .map(({ id, name, efforts }) => ({ id, name, efforts })),
      efforts: EFFORTS.map(id => ({ id, label: LABEL[id] })),
      active,
      footer: [
        ...(hasOverflow
          ? [{ label: more ? '戻る' : '他のモデル', message: { more: !more } }]
          : []),
        ...(choice
          ? [{ label: '既定に戻す', message: { reset: true as const } }]
          : []),
      ],
    }

    return (
      <Box
        position="absolute"
        anchor="above"
        right={0}
        borderStyle="round"
        borderColor="promptBorder"
        backgroundColor="userMessageBackground"
        paddingX={1}
      >
        <Client key="picker" module="./picker.tsx" props={props} />
      </Box>
    )
  })

  on('ui.message', { element: 'picker' }, async ($, e, next) => {
    const message = (e.data ?? {}) as {
      pick?: unknown
      more?: unknown
      reset?: unknown
      close?: unknown
    }

    if (message.pick) {
      const choice = resolve(message.pick, await getCatalog($))

      if (choice) {
        await pick($, choice)
      }
    } else if (message.reset) {
      await pick($, null)
    } else if (message.close) {
      await update($, isOpen, () => false)
    } else if (typeof message.more === 'boolean') {
      const isOverflow = message.more
      await update($, isMore, () => isOverflow)
    }

    return next(e)
  })
}
