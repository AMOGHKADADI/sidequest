'use client'

import { BellRing, Plus, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'

import {
  COLOR_STYLES,
  PLANNER_VIEW_META,
  SLOT_MINUTES_OPTIONS,
  allTags,
  formatMinutes,
  type PlannerColor,
  type PlannerView,
  type TimeFormat,
} from '@/lib/sidequest/planner'
import { useSideQuest } from '@/lib/sidequest/store'
import { cn } from '@/lib/utils'

import { Sheet } from '../sheet'
import { ColorPicker, FIELD_INPUT, FIELD_LABEL, FIELD_SELECT, SECONDARY_BUTTON, Segmented } from './ui'

export type CustomizeSection = 'schedule' | 'lists' | 'categories' | 'tags'

interface PlannerCustomizeSheetProps {
  open: boolean
  onClose: () => void
  notify: (message: string) => void
  initialSection?: CustomizeSection
}

const SECTIONS: { id: CustomizeSection; label: string }[] = [
  { id: 'schedule', label: 'Schedule' },
  { id: 'lists', label: 'Lists' },
  { id: 'categories', label: 'Categories' },
  { id: 'tags', label: 'Tags' },
]

export function PlannerCustomizeSheet(props: PlannerCustomizeSheetProps) {
  if (!props.open) return null
  return <CustomizeBody key={props.initialSection ?? 'schedule'} {...props} />
}

function hourLabel(hour: number, format: TimeFormat): string {
  if (hour === 24) return format === '24h' ? '24:00' : '12:00 am (midnight)'
  return formatMinutes(hour * 60, format)
}

function CustomizeBody({ onClose, notify, initialSection }: PlannerCustomizeSheetProps) {
  const { state, actions } = useSideQuest()
  const planner = state.planner
  const settings = planner.settings
  const [section, setSection] = useState<CustomizeSection>(initialSection ?? 'schedule')
  const [notificationPermission, setNotificationPermission] = useState<string>(() =>
    typeof Notification === 'undefined' ? 'unsupported' : Notification.permission,
  )

  return (
    <Sheet open onClose={onClose} title="make it yours" eyebrow="planner · customization" surface="dialog">
      <div role="tablist" aria-label="Customization sections" className="-mx-1 mb-4 flex gap-1.5 overflow-x-auto px-1 pb-1 sq-no-scrollbar">
        {SECTIONS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={section === item.id}
            onClick={() => setSection(item.id)}
            className={cn(
              'min-h-9 shrink-0 rounded-full border-2 px-3 text-[12px] font-bold transition active:translate-y-px',
              section === item.id ? 'border-card-line bg-foreground text-background' : 'border-card-line/15 bg-card hover:bg-muted',
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      {section === 'schedule' ? (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="planner-start-hour" className={FIELD_LABEL}>
                Day starts at
              </label>
              <select
                id="planner-start-hour"
                value={settings.startHour}
                onChange={(event) => actions.updatePlannerSettings({ startHour: Number(event.target.value) })}
                className={FIELD_SELECT}
              >
                {Array.from({ length: 13 }, (_, hour) => hour)
                  .filter((hour) => hour <= Math.min(12, settings.endHour - 2))
                  .map((hour) => (
                    <option key={hour} value={hour}>
                      {hourLabel(hour, settings.timeFormat)}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label htmlFor="planner-end-hour" className={FIELD_LABEL}>
                Day ends at
              </label>
              <select
                id="planner-end-hour"
                value={settings.endHour}
                onChange={(event) => actions.updatePlannerSettings({ endHour: Number(event.target.value) })}
                className={FIELD_SELECT}
              >
                {Array.from({ length: 25 }, (_, hour) => hour)
                  .filter((hour) => hour >= settings.startHour + 2 && hour <= 24)
                  .map((hour) => (
                    <option key={hour} value={hour}>
                      {hourLabel(hour, settings.timeFormat)}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div>
            <span className={FIELD_LABEL}>Time grid step</span>
            <Segmented
              label="Time grid step"
              value={settings.slotMinutes}
              onChange={(value) => actions.updatePlannerSettings({ slotMinutes: value })}
              options={SLOT_MINUTES_OPTIONS.map((value) => ({ id: value, label: value === 60 ? '1 hour' : `${value} min` }))}
            />
          </div>

          <div>
            <span className={FIELD_LABEL}>Week starts on</span>
            <Segmented
              label="Week starts on"
              value={settings.weekStartsOn}
              onChange={(value) => actions.updatePlannerSettings({ weekStartsOn: value as 0 | 1 })}
              options={[
                { id: 1, label: 'Monday' },
                { id: 0, label: 'Sunday' },
              ]}
            />
          </div>

          <div>
            <span className={FIELD_LABEL}>Clock format</span>
            <Segmented
              label="Clock format"
              value={settings.timeFormat}
              onChange={(value) => actions.updatePlannerSettings({ timeFormat: value as TimeFormat })}
              options={[
                { id: '12h', label: '12-hour' },
                { id: '24h', label: '24-hour' },
              ]}
            />
          </div>

          <div>
            <span className={FIELD_LABEL}>Opens on</span>
            <Segmented
              label="Default planner view"
              value={settings.defaultView}
              onChange={(value) => actions.updatePlannerSettings({ defaultView: value as PlannerView })}
              options={PLANNER_VIEW_META.map((view) => ({ id: view.id, label: view.label }))}
            />
          </div>

          <button
            type="button"
            aria-pressed={settings.showCompleted}
            onClick={() => actions.updatePlannerSettings({ showCompleted: !settings.showCompleted })}
            className="flex min-h-12 items-center justify-between gap-3 rounded-tile border-2 border-card-line/15 bg-card px-3.5 text-left"
          >
            <span>
              <span className="block text-[13.5px] font-bold">Show completed tasks</span>
              <span className="block text-[11.5px] font-medium text-muted-foreground">keep a collapsible “done” pile in every list</span>
            </span>
            <span
              aria-hidden="true"
              className={cn(
                'relative h-7 w-12 shrink-0 rounded-full border-2 border-card-line transition',
                settings.showCompleted ? 'bg-lime' : 'bg-muted',
              )}
            >
              <span
                className={cn(
                  'absolute top-0.5 size-5 rounded-full border-2 border-card-line bg-card transition-all',
                  settings.showCompleted ? 'left-[22px]' : 'left-0.5',
                )}
              />
            </span>
          </button>

          <div className="rounded-tile border-2 border-card-line/15 bg-card p-3.5">
            <p className="flex items-center gap-1.5 text-[13px] font-bold">
              <BellRing className="size-4" strokeWidth={2.4} aria-hidden="true" />
              Reminders
            </p>
            {notificationPermission === 'granted' ? (
              <p className="mt-1 text-[12px] font-medium text-muted-foreground">
                browser notifications are on. task and block reminders buzz you when the tab is open.
              </p>
            ) : notificationPermission === 'default' ? (
              <>
                <p className="mt-1 text-[12px] font-medium text-muted-foreground">
                  allow notifications and reminders will show up as browser alerts too.
                </p>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const result = await Notification.requestPermission()
                      setNotificationPermission(result)
                      notify(result === 'granted' ? 'browser reminders on.' : 'no worries — reminders still show in-app.')
                    } catch {
                      notify('could not ask for notifications here.')
                    }
                  }}
                  className={cn(SECONDARY_BUTTON, 'mt-2.5')}
                >
                  enable browser reminders
                </button>
              </>
            ) : notificationPermission === 'denied' ? (
              <p className="mt-1 text-[12px] font-medium text-muted-foreground">
                browser notifications are blocked for this site — reminders still appear inside SideQuest while it&apos;s open.
              </p>
            ) : (
              <p className="mt-1 text-[12px] font-medium text-muted-foreground">
                this browser doesn&apos;t support notifications — reminders appear inside SideQuest while it&apos;s open.
              </p>
            )}
          </div>
        </div>
      ) : null}

      {section === 'lists' ? (
        <EntityManager
          kind="list"
          items={planner.lists}
          counts={Object.fromEntries(planner.lists.map((list) => [list.id, planner.tasks.filter((task) => task.listId === list.id).length]))}
          countLabel={(count) => `${count} task${count === 1 ? '' : 's'}`}
          note="lists hold your tasks. deleting a list also removes the tasks inside it."
          onAdd={(input) => {
            const ok = actions.addPlannerList(input)
            if (ok) notify('list added.')
            return ok
          }}
          onRename={(id, name) => actions.updatePlannerList(id, { name })}
          onRecolor={(id, color) => actions.updatePlannerList(id, { color })}
          onDelete={(id) => {
            const ok = actions.deletePlannerList(id)
            notify(ok ? 'list deleted.' : 'keep at least one list around.')
            return ok
          }}
        />
      ) : null}

      {section === 'categories' ? (
        <EntityManager
          kind="category"
          items={planner.categories}
          counts={Object.fromEntries(
            planner.categories.map((category) => [
              category.id,
              planner.tasks.filter((task) => task.categoryId === category.id).length +
                planner.blocks.filter((block) => block.categoryId === category.id).length,
            ]),
          )}
          countLabel={(count) => `${count} item${count === 1 ? '' : 's'}`}
          note="categories colour-code tasks and timetable blocks. deleting one keeps the tasks and blocks, just uncategorised."
          onAdd={(input) => {
            const ok = actions.addPlannerCategory(input)
            if (ok) notify('category added.')
            return ok
          }}
          onRename={(id, name) => actions.updatePlannerCategory(id, { name })}
          onRecolor={(id, color) => actions.updatePlannerCategory(id, { color })}
          onDelete={(id) => {
            actions.deletePlannerCategory(id)
            notify('category deleted.')
            return true
          }}
        />
      ) : null}

      {section === 'tags' ? (
        <div>
          {allTags(planner).length === 0 ? (
            <p className="rounded-tile border-2 border-dashed border-card-line/20 px-3.5 py-4 text-[12.5px] font-semibold text-muted-foreground">
              no tags yet. add them while typing a task with # like <span className="font-extrabold text-foreground">#school</span> or{' '}
              <span className="font-extrabold text-foreground">#urgent</span>.
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {allTags(planner).map((item) => (
                <li key={item.tag} className="flex items-center gap-3 rounded-tile border-2 border-card-line/15 bg-card px-3 py-2">
                  <span className="min-w-0 flex-1 truncate text-[13.5px] font-bold">#{item.tag}</span>
                  <span className="text-[11.5px] font-bold tabular-nums text-muted-foreground">
                    {item.count} task{item.count === 1 ? '' : 's'}
                  </span>
                  <button
                    type="button"
                    aria-label={`Remove tag ${item.tag} from every task`}
                    onClick={() => {
                      actions.removePlannerTag(item.tag)
                      notify('tag removed.')
                    }}
                    className="flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground transition hover:bg-muted hover:text-foreground"
                  >
                    <Trash2 className="size-4" strokeWidth={2.4} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}

      <p className="mt-4 text-[11.5px] font-semibold text-muted-foreground">changes save to your account automatically.</p>
    </Sheet>
  )
}

interface EntityManagerProps {
  kind: 'list' | 'category'
  items: { id: string; name: string; color: PlannerColor }[]
  counts: Record<string, number>
  countLabel: (count: number) => string
  note: string
  onAdd: (input: { name: string; color: PlannerColor }) => boolean
  onRename: (id: string, name: string) => void
  onRecolor: (id: string, color: PlannerColor) => void
  onDelete: (id: string) => boolean
}

function EntityManager({ kind, items, counts, countLabel, note, onAdd, onRename, onRecolor, onDelete }: EntityManagerProps) {
  const [name, setName] = useState('')
  const [color, setColor] = useState<PlannerColor>(kind === 'list' ? 'lime' : 'lavender')
  const [error, setError] = useState('')
  const noun = kind === 'list' ? 'list' : 'category'

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const clean = name.replace(/\s+/g, ' ').trim()
    if (!clean) {
      setError(`give the ${noun} a name first.`)
      return
    }
    if (clean.length > 40) {
      setError('keep it under 40 characters.')
      return
    }
    if (items.some((item) => item.name.toLowerCase() === clean.toLowerCase())) {
      setError('that name is already in use.')
      return
    }
    if (!onAdd({ name: clean, color })) {
      setError(`couldn't add that ${noun} — you may have hit the limit.`)
      return
    }
    setName('')
    setError('')
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-[12px] font-semibold text-muted-foreground">{note}</p>

      <ul className="flex flex-col gap-2.5">
        {items.map((item) => (
          <EntityRow
            key={item.id}
            item={item}
            otherNames={items.filter((other) => other.id !== item.id).map((other) => other.name)}
            meta={countLabel(counts[item.id] ?? 0)}
            canDelete={kind === 'list' ? items.length > 1 : true}
            noun={noun}
            onRename={(next) => onRename(item.id, next)}
            onRecolor={(next) => onRecolor(item.id, next)}
            onDelete={() => onDelete(item.id)}
          />
        ))}
      </ul>

      <form onSubmit={submit} className="rounded-tile border-2 border-card-line/15 bg-card p-3" noValidate>
        <label htmlFor={`new-${kind}-name`} className={FIELD_LABEL}>
          New {noun}
        </label>
        <div className="flex gap-2">
          <input
            id={`new-${kind}-name`}
            value={name}
            onChange={(event) => {
              setName(event.target.value)
              if (error) setError('')
            }}
            maxLength={40}
            placeholder={kind === 'list' ? 'e.g. Side projects' : 'e.g. Reading'}
            className={FIELD_INPUT}
          />
          <button type="submit" className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full bg-foreground px-4 text-[13px] font-bold text-background transition hover:opacity-90 active:translate-y-px">
            <Plus className="size-4" strokeWidth={2.8} aria-hidden="true" />
            add
          </button>
        </div>
        <div className="mt-2.5">
          <ColorPicker value={color} onChange={setColor} label={`New ${noun} colour`} />
        </div>
        {error ? (
          <p role="alert" className="mt-2 text-[12px] font-bold text-coral">
            {error}
          </p>
        ) : null}
      </form>
    </div>
  )
}

function EntityRow({
  item,
  otherNames,
  meta,
  canDelete,
  noun,
  onRename,
  onRecolor,
  onDelete,
}: {
  item: { id: string; name: string; color: PlannerColor }
  otherNames: string[]
  meta: string
  canDelete: boolean
  noun: string
  onRename: (name: string) => void
  onRecolor: (color: PlannerColor) => void
  onDelete: () => boolean
}) {
  const [draft, setDraft] = useState(item.name)
  const [error, setError] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [expanded, setExpanded] = useState(false)

  const commit = () => {
    const clean = draft.replace(/\s+/g, ' ').trim()
    if (clean === item.name) {
      setError('')
      return
    }
    if (!clean) {
      setDraft(item.name)
      setError('name cannot be empty.')
      return
    }
    if (otherNames.some((name) => name.toLowerCase() === clean.toLowerCase())) {
      setDraft(item.name)
      setError('that name is already in use.')
      return
    }
    onRename(clean)
    setDraft(clean)
    setError('')
  }

  return (
    <li className="rounded-tile border-2 border-card-line/15 bg-card p-2.5">
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label={`Change ${noun} colour`}
          aria-expanded={expanded}
          onClick={() => setExpanded((value) => !value)}
          className="flex size-10 shrink-0 items-center justify-center rounded-full transition hover:bg-muted"
        >
          <span aria-hidden="true" className={cn('size-5 rounded-full border-2 border-card-line', COLOR_STYLES[item.color].bg)} />
        </button>
        <label htmlFor={`${noun}-name-${item.id}`} className="sr-only">
          {noun} name
        </label>
        <input
          id={`${noun}-name-${item.id}`}
          value={draft}
          onChange={(event) => {
            setDraft(event.target.value)
            if (error) setError('')
          }}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              event.currentTarget.blur()
            }
          }}
          maxLength={40}
          className="h-10 min-w-0 flex-1 rounded-xl border-2 border-transparent bg-transparent px-2 text-[13.5px] font-bold focus:border-card-line/40"
        />
        <span className="hidden shrink-0 text-[11px] font-bold text-muted-foreground min-[380px]:inline">{meta}</span>
        {canDelete ? (
          <button
            type="button"
            aria-label={confirming ? `Tap again to delete ${item.name}` : `Delete ${item.name}`}
            onClick={() => {
              if (!confirming) {
                setConfirming(true)
                return
              }
              onDelete()
            }}
            className={cn(
              'flex min-h-9 shrink-0 items-center justify-center rounded-full transition',
              confirming ? 'bg-coral px-2.5 text-[11px] font-extrabold text-coral-ink' : 'size-9 text-muted-foreground hover:bg-muted hover:text-foreground',
            )}
          >
            {confirming ? 'sure?' : <Trash2 className="size-4" strokeWidth={2.4} aria-hidden="true" />}
          </button>
        ) : null}
      </div>
      {expanded ? (
        <div className="mt-2 border-t border-card-line/10 pt-2.5">
          <ColorPicker
            value={item.color}
            onChange={(next) => {
              onRecolor(next)
              setExpanded(false)
            }}
            label={`${item.name} colour`}
          />
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="mt-1 px-2 text-[11.5px] font-bold text-coral">
          {error}
        </p>
      ) : null}
    </li>
  )
}
