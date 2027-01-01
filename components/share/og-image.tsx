/**
 * The 1200×630 share card rendered to a PNG by `next/og`.
 * Inline styles only — this tree is painted by Satori, not the browser.
 */

import {
  SHARE_COLOR_HEX,
  SHARE_HEX,
  formatShareDuration,
  shareWeekdayLabels,
  type SharedBlock,
  type SharedSnapshot,
  type SharedTask,
} from '@/lib/sidequest/share'
import { PRIORITY_META } from '@/lib/sidequest/planner'

const INK = SHARE_HEX.ink
const CREAM = SHARE_HEX.cream
const MUTED = SHARE_HEX.muted
const DISPLAY = "'Archivo Black', 'Arial Black', sans-serif"
const BODY = "'DM Sans', sans-serif"

function fit(text: string, max: number): string {
  const clean = text.replace(/\s+/g, ' ').trim()
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean
}

function TaskRow({ task }: { task: SharedTask }) {
  const soft = SHARE_COLOR_HEX[task.categoryColor]
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        padding: '9px 14px',
        borderRadius: 16,
        background: SHARE_HEX.card,
        border: `2px solid ${INK}`,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: 26,
          height: 26,
          borderRadius: 8,
          border: `3px solid ${INK}`,
          background: task.done ? INK : SHARE_HEX.card,
        }}
      >
        {task.done ? <div style={{ display: 'flex', width: 10, height: 10, borderRadius: 3, background: CREAM }} /> : null}
      </div>
      <div
        style={{
          display: 'flex',
          flex: 1,
          minWidth: 0,
          fontSize: 22,
          fontWeight: 700,
          fontFamily: BODY,
          color: task.done ? MUTED : INK,
          textDecoration: task.done ? 'line-through' : 'none',
        }}
      >
        {fit(task.title, 44)}
      </div>
      {task.priority !== 'none' ? (
        <div
          style={{
            display: 'flex',
            padding: '3px 10px',
            borderRadius: 999,
            fontSize: 13,
            fontWeight: 700,
            fontFamily: BODY,
            background: task.priority === 'high' ? SHARE_HEX.coral : task.priority === 'medium' ? SHARE_HEX.sun : SHARE_HEX.sky,
            color: INK,
          }}
        >
          {PRIORITY_META[task.priority].short.toUpperCase()}
        </div>
      ) : null}
      {task.category ? (
        <div
          style={{
            display: 'flex',
            padding: '3px 10px',
            borderRadius: 999,
            fontSize: 13,
            fontWeight: 700,
            fontFamily: BODY,
            background: soft,
            border: `2px solid ${INK}`,
            color: INK,
          }}
        >
          {fit(task.category, 14)}
        </div>
      ) : null}
    </div>
  )
}

function BlockRow({ block, format }: { block: SharedBlock; format: SharedSnapshot['timeFormat'] }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          minWidth: 132,
          padding: '6px 12px',
          borderRadius: 12,
          border: `2px solid ${INK}`,
          background: SHARE_COLOR_HEX[block.color],
          color: INK,
          fontSize: 16,
          fontWeight: 700,
          fontFamily: BODY,
        }}
      >
        {fit(`${formatBlockStart(block, format)}`, 18)}
      </div>
      <div style={{ display: 'flex', fontSize: 22, fontWeight: 700, fontFamily: BODY, color: INK }}>{fit(block.title, 30)}</div>
    </div>
  )
}

function formatBlockStart(block: SharedBlock, format: SharedSnapshot['timeFormat']): string {
  const total = ((Math.round(block.start) % 1440) + 1440) % 1440
  const hours = Math.floor(total / 60)
  const mins = total % 60
  if (format === '24h') return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')} · ${formatShareDuration(block.duration)}`
  const suffix = hours >= 12 ? 'pm' : 'am'
  const hour12 = hours % 12 === 0 ? 12 : hours % 12
  return `${hour12}:${String(mins).padStart(2, '0')} ${suffix} · ${formatShareDuration(block.duration)}`
}

function TaskRail({ snapshot, percent }: { snapshot: SharedSnapshot; percent: number }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14, width: 240 }}>
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          background: SHARE_HEX.lime,
          border: `3px solid ${INK}`,
          borderRadius: 26,
          padding: '18px 20px',
        }}
      >
        <div style={{ display: 'flex', fontFamily: DISPLAY, fontSize: 62, lineHeight: 0.9, color: INK }}>{percent}%</div>
        <div style={{ display: 'flex', marginTop: 8, fontFamily: BODY, fontSize: 18, fontWeight: 700, color: INK }}>
          {snapshot.stats.done} of {snapshot.tasks.length} done
        </div>
        <div style={{ display: 'flex', height: 12, borderRadius: 999, background: 'rgba(18,18,18,0.16)', marginTop: 12 }}>
          <div style={{ display: 'flex', width: `${Math.max(4, percent)}%`, height: 12, borderRadius: 999, background: INK }} />
        </div>
      </div>
      {snapshot.kind === 'today' ? (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 4,
            background: SHARE_HEX.card,
            border: `2px solid ${INK}`,
            borderRadius: 22,
            padding: '14px 18px',
          }}
        >
          <div style={{ display: 'flex', fontFamily: BODY, fontSize: 14, fontWeight: 700, letterSpacing: 1.4, color: MUTED }}>ON THE CLOCK</div>
          <div style={{ display: 'flex', fontFamily: DISPLAY, fontSize: 30, lineHeight: 1, color: INK }}>{formatShareDuration(snapshot.stats.minutes)}</div>
          <div style={{ display: 'flex', fontFamily: BODY, fontSize: 15, fontWeight: 700, color: MUTED }}>
            across {snapshot.blocks.length} block{snapshot.blocks.length === 1 ? '' : 's'}
          </div>
        </div>
      ) : null}
    </div>
  )
}

function TimetableBody({ snapshot }: { snapshot: SharedSnapshot }) {
  const span = Math.max(60, (snapshot.endHour - snapshot.startHour) * 60)
  const gridHeight = 250
  const days = shareWeekdayLabels(snapshot.weekStartsOn)
  const hourLabels: number[] = []
  for (let hour = snapshot.startHour; hour <= snapshot.endHour; hour += 2) hourLabels.push(hour)

  return (
    <div style={{ display: 'flex', gap: 10, flex: 1 }}>
      <div style={{ display: 'flex', flexDirection: 'column', width: 46, paddingTop: 25 }}>
        <div style={{ display: 'flex', position: 'relative', height: gridHeight }}>
          {hourLabels.map((hour) => {
            const ratio = (hour * 60 - snapshot.startHour * 60) / span
            const top = Math.min(gridHeight - 16, Math.max(0, Math.round(ratio * gridHeight) - 8))
            const suffix = hour >= 12 ? 'p' : 'a'
            const h12 = hour % 12 === 0 ? 12 : hour % 12
            return (
              <div key={hour} style={{ display: 'flex', position: 'absolute', top, left: 0, fontFamily: BODY, fontSize: 13, fontWeight: 700, color: MUTED }}>
                {snapshot.timeFormat === '24h' ? `${String(hour).padStart(2, '0')}:00` : `${h12}${suffix}`}
              </div>
            )
          })}
        </div>
      </div>
      {days.map(({ day, short }, index) => {
        const dayBlocks = snapshot.blocks
          .filter((block) => (block.date ? new Date(`${block.date}T12:00:00`).getDay() === day : block.days.includes(day)))
          .sort((a, b) => a.start - b.start)
        return (
          <div key={day} style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'center', fontFamily: BODY, fontSize: 13, fontWeight: 700, letterSpacing: 1, color: MUTED, paddingBottom: 5 }}>
              {short.toUpperCase()}
            </div>
            <div
              style={{
                display: 'flex',
                position: 'relative',
                height: gridHeight,
                borderRadius: 12,
                background: index % 2 === 0 ? SHARE_HEX.card : '#f6f4ef',
                border: `2px solid ${SHARE_HEX.line}`,
              }}
            >
              {dayBlocks.map((block, blockIndex) => {
                const topRatio = (block.start - snapshot.startHour * 60) / span
                const heightRatio = block.duration / span
                const top = Math.max(0, Math.round(topRatio * gridHeight))
                const height = Math.max(20, Math.min(gridHeight - top, Math.round(heightRatio * gridHeight)))
                return (
                  <div
                    key={`${block.title}:${blockIndex}`}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      position: 'absolute',
                      top,
                      left: 3,
                      right: 3,
                      height,
                      borderRadius: 9,
                      border: `2px solid ${INK}`,
                      background: SHARE_COLOR_HEX[block.color],
                      padding: '2px 5px',
                      overflow: 'hidden',
                    }}
                  >
                    <div style={{ display: 'flex', fontFamily: BODY, fontSize: 12, fontWeight: 700, color: INK, lineHeight: 1.15 }}>
                      {fit(block.title, height >= 40 ? 14 : 10)}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )
      })}
    </div>
  )
}

export function ShareOgImage({ snapshot, siteUrl }: { snapshot: SharedSnapshot; siteUrl: string }) {
  const percent = snapshot.tasks.length === 0 ? 0 : Math.round((snapshot.stats.done / snapshot.tasks.length) * 100)
  const shownTasks = snapshot.tasks.slice(0, snapshot.kind === 'today' ? 4 : 5)
  const hiddenTasks = snapshot.tasks.length - shownTasks.length
  const shownBlocks = snapshot.kind === 'today' ? snapshot.blocks.slice(0, 3) : []
  const hiddenBlocks = snapshot.blocks.length - shownBlocks.length
  const titleSize = snapshot.title.length > 20 ? 44 : 56

  return (
    <div style={{ display: 'flex', width: 1200, height: 630, background: SHARE_HEX.backdrop, padding: 30, fontFamily: BODY }}>
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          flex: 1,
          background: CREAM,
          border: `4px solid ${INK}`,
          borderRadius: 44,
          padding: '34px 40px 28px',
          justifyContent: 'space-between',
        }}
      >
        {/* Brand row */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            <div style={{ display: 'flex', background: SHARE_HEX.lime, borderRadius: 10, padding: '2px 10px 4px', fontFamily: DISPLAY, fontSize: 34, color: INK }}>SIDE</div>
            <div style={{ display: 'flex', fontFamily: DISPLAY, fontSize: 34, color: INK }}>QUEST</div>
            <div style={{ display: 'flex', marginLeft: 14, fontFamily: BODY, fontSize: 15, fontWeight: 700, letterSpacing: 2, color: MUTED }}>
              THE GEN Z PLANNER
            </div>
          </div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              background: INK,
              color: CREAM,
              borderRadius: 999,
              padding: '10px 20px',
              fontFamily: BODY,
              fontSize: 19,
              fontWeight: 700,
            }}
          >
            shared by {snapshot.author}
          </div>
        </div>

        {/* Title */}
        <div style={{ display: 'flex', flexDirection: 'column', marginTop: 14 }}>
          <div style={{ display: 'flex', fontFamily: DISPLAY, fontSize: titleSize, lineHeight: 0.95, color: INK }}>{fit(snapshot.title, 34)}</div>
          <div style={{ display: 'flex', marginTop: 10, fontFamily: BODY, fontSize: 21, fontWeight: 700, color: MUTED }}>{fit(snapshot.subtitle, 70)}</div>
        </div>

        {/* Body */}
        {snapshot.kind === 'timetable' ? (
          <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, marginTop: 16 }}>
            <TimetableBody snapshot={snapshot} />
          </div>
        ) : (
          <div style={{ display: 'flex', gap: 24, flex: 1, minHeight: 0, marginTop: 16 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 9, flex: 1, minWidth: 0 }}>
              {shownTasks.length === 0 ? (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flex: 1,
                    border: `2px dashed ${SHARE_HEX.line}`,
                    borderRadius: 20,
                    fontFamily: BODY,
                    fontSize: 22,
                    fontWeight: 700,
                    color: MUTED,
                  }}
                >
                  a clear day. nothing due.
                </div>
              ) : (
                shownTasks.map((task, index) => <TaskRow key={`${task.title}:${index}`} task={task} />)
              )}
              {hiddenTasks > 0 ? (
                <div style={{ display: 'flex', paddingLeft: 6, fontFamily: BODY, fontSize: 17, fontWeight: 700, color: MUTED }}>+ {hiddenTasks} more on the list</div>
              ) : null}
              {shownBlocks.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 7, marginTop: 4 }}>
                  {shownBlocks.map((block, index) => (
                    <BlockRow key={`${block.title}:${index}`} block={block} format={snapshot.timeFormat} />
                  ))}
                  {hiddenBlocks > 0 ? (
                    <div style={{ display: 'flex', paddingLeft: 6, fontFamily: BODY, fontSize: 15, fontWeight: 700, color: MUTED }}>
                      + {hiddenBlocks} more block{hiddenBlocks === 1 ? '' : 's'}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
            <TaskRail snapshot={snapshot} percent={percent} />
          </div>
        )}

        {/* Footer */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 18, paddingTop: 14, borderTop: `2px solid ${SHARE_HEX.line}` }}>
          <div style={{ display: 'flex', fontFamily: BODY, fontSize: 17, fontWeight: 700, color: INK }}>plan · do · crash · recover · repeat</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontFamily: BODY, fontSize: 18, fontWeight: 700, color: INK }}>{fit(siteUrl, 46)}</div>
        </div>
      </div>
    </div>
  )
}
