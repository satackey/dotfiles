import type { ClientSurface } from 'claude-code'

import type { Effort, PickerMessage, PickerProps } from '../types'

// マス目の寸法(文字セル)。描画とクリック判定の両方がこれを使う
const NAME_WIDTH = 12
const CELL_WIDTH = 6
const FOOTER_WIDTH = 12
const CLOSE_DELAY_MS = 600

type State = { x: number; y: number } | null

// 外れてすぐ消えるとうっとうしいので、少し待ってから閉じる
let stopClosing: (() => void) | undefined
const cancelClosing = () => {
  stopClosing?.()
  stopClosing = undefined
}

const hit = (props: PickerProps, x: number, y: number): PickerMessage | null => {
  const row = props.rows[y]

  if (row) {
    const column = Math.floor((x - NAME_WIDTH) / CELL_WIDTH)

    if (row.efforts.length === 0) {
      return column === 0 ? { pick: { model: row.id, effort: null } } : null
    }

    const effort = props.efforts[column]?.id

    return effort && row.efforts.includes(effort)
      ? { pick: { model: row.id, effort } }
      : null
  }

  if (y !== props.rows.length || x < 0) {
    return null
  }

  return props.footer[Math.floor(x / FOOTER_WIDTH)]?.message ?? null
}

export default function Picker(
  props: PickerProps,
  surface: ClientSurface<State>,
) {
  const { Box, Text } = surface.elements
  const at = surface.state ?? null

  surface.onPointer(event => {
    if (event.type === 'leave') {
      surface.setState(null)
      cancelClosing()
      stopClosing = surface.every(CLOSE_DELAY_MS, () => {
        cancelClosing()
        surface.post({ close: true })
      })

      return
    }

    cancelClosing()

    if (event.type === 'down' && event.button === 'left') {
      const message = hit(props, event.x, event.y)

      if (message) {
        surface.post(message)
      }
    } else if (at?.x !== event.x || at?.y !== event.y) {
      surface.setState({ x: event.x, y: event.y })
    }
  })

  const isOver = (y: number, left: number, width: number) =>
    at !== null && at.y === y && at.x >= left && at.x < left + width

  const cell = (
    y: number,
    index: number,
    model: string,
    effort: Effort | null,
    label: string,
  ) => {
    const isActive =
      props.active.model === model && props.active.effort === effort
    const isHovered = isOver(y, NAME_WIDTH + index * CELL_WIDTH, CELL_WIDTH)

    return (
      <Box
        key={`${model}:${effort ?? 'none'}`}
        width={CELL_WIDTH}
        justifyContent="center"
        {...(isActive
          ? { backgroundColor: 'claude' }
          : isHovered
            ? { backgroundColor: 'promptBorder' }
            : {})}
      >
        <Text
          bold={isActive}
          {...(isActive ? { color: 'inverseText' } : {})}
          dimColor={!isActive && !isHovered}
        >
          {label}
        </Text>
      </Box>
    )
  }

  return (
    <Box
      flexDirection="column"
      width={NAME_WIDTH + CELL_WIDTH * props.efforts.length}
      backgroundColor="userMessageBackground"
    >
      {props.rows.map((row, y) => (
        <Box key={row.id} height={1}>
          <Box width={NAME_WIDTH}>
            <Text bold={row.id === props.active.model}>{row.name}</Text>
          </Box>
          {row.efforts.length === 0
            ? cell(y, 0, row.id, null, '—')
            : props.efforts.map(({ id, label }, index) =>
                row.efforts.includes(id) ? (
                  cell(y, index, row.id, id, label)
                ) : (
                  <Box key={`${row.id}:${id}`} width={CELL_WIDTH} />
                ),
              )}
        </Box>
      ))}
      <Box height={1}>
        {props.footer.map(({ label }, index) => (
          <Box key={label} width={FOOTER_WIDTH}>
            <Text
              dimColor={
                !isOver(props.rows.length, index * FOOTER_WIDTH, FOOTER_WIDTH)
              }
            >
              {label}
            </Text>
          </Box>
        ))}
      </Box>
    </Box>
  )
}
