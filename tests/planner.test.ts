import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import {
  addBlock,
  addCategory,
  addDaysKey,
  addList,
  addSubtask,
  addTask,
  allTags,
  blocksOnDate,
  blocksOverlapping,
  collectPlannerReminders,
  createInitialPlanner,
  deleteCategory,
  deleteList,
  formatMinutes,
  layoutDayBlocks,
  monthGridKeys,
  moveBlock,
  moveTaskToDate,
  nextRecurrenceKey,
  parseQuickAdd,
  plannerProgress,
  quickAddTask,
  removeTagEverywhere,
  reorderTasks,
  sanitizePlanner,
  toggleSubtask,
  toggleTask,
  updateBlock,
  updateSettings,
  updateTask,
  weekKeys,
  weekdayOfKey,
} from '../lib/sidequest/planner'
import { validateSideQuestState } from '../lib/sidequest/state-validation.server'

const TODAY = '2026-06-25' // Thursday
const NOW = new Date(2026, 5, 25, 10, 0, 0)

function stateWith(planner: unknown) {
  return {
    version: 3,
    onboarded: true,
    answers: {},
    goals: [],
    completions: {},
    userQuests: [],
    saved: [],
    arcExtras: {},
    habits: [],
    notes: [],
    money: [],
    events: [],
    focusSessions: [],
    moods: {},
    energy: {},
    recapBestMoments: {},
    planner,
  }
}

describe('planner defaults and sanitizing', () => {
  it('starts with usable lists, categories and settings', () => {
    const planner = createInitialPlanner(NOW)
    assert.ok(planner.lists.length >= 1)
    assert.ok(planner.categories.length >= 1)
    assert.equal(planner.settings.weekStartsOn, 1)
    assert.equal(planner.tasks.length, 0)
    assert.equal(planner.blocks.length, 0)
    assert.equal(sanitizePlanner(undefined).lists.length, planner.lists.length)
  })

  it('repairs corrupt or legacy documents instead of throwing', () => {
    const planner = sanitizePlanner({
      lists: [{ id: 'x', name: '  School  ', color: 'neon' }, { id: 'y', name: '' }],
      categories: 'nope',
      tasks: [
        { id: 't1', title: 'read', listId: 'missing', color: 5, priority: 'URGENT', dueDate: '2026-13-40', tags: ['#Math', 'math'], reminderMinutes: 999 },
        { id: 't2', title: '' },
      ],
      blocks: [
        { id: 'b1', title: 'study', kind: 'nap', start: 5000, duration: -5, days: [1, 1, 9], date: '' },
        { id: 'b2', title: 'no days', days: [] },
      ],
      doneLog: { [TODAY]: 3, 'not-a-date': 2, [addDaysKey(TODAY, -1)]: -4 },
      settings: { startHour: 23, endHour: 1, slotMinutes: 7, weekStartsOn: 9, timeFormat: 'clock', showCompleted: 'yes', defaultView: 'nope' },
    })
    assert.deepEqual(planner.lists.map((list) => list.name), ['School'])
    assert.equal(planner.lists[0].color, 'lime')
    assert.deepEqual(planner.categories, [])
    assert.equal(planner.tasks.length, 1)
    assert.equal(planner.tasks[0].listId, 'x')
    assert.equal(planner.tasks[0].priority, 'none')
    assert.equal(planner.tasks[0].dueDate, '')
    assert.deepEqual(planner.tasks[0].tags, ['math'])
    assert.equal(planner.tasks[0].reminderMinutes, -1)
    assert.equal(planner.blocks.length, 1)
    assert.equal(planner.blocks[0].kind, 'activity')
    assert.equal(planner.blocks[0].start, 1435)
    assert.equal(planner.blocks[0].duration, 5)
    assert.deepEqual(planner.blocks[0].days, [1])
    assert.deepEqual(planner.doneLog, { [TODAY]: 3 })
    assert.equal(planner.settings.slotMinutes, 30)
    assert.equal(planner.settings.weekStartsOn, 1)
    assert.equal(planner.settings.timeFormat, '12h')
    assert.equal(planner.settings.defaultView, 'today')
    assert.ok(planner.settings.endHour > planner.settings.startHour + 1)
  })

  it('round-trips documents built through the mutators unchanged', () => {
    let planner = createInitialPlanner(NOW)
    planner = addList(planner, { name: 'Side projects', color: 'coral' }, NOW.toISOString()).planner
    planner = addCategory(planner, { name: 'Reading', color: 'sky' }, NOW.toISOString()).planner
    const listId = planner.lists[0].id
    const catId = planner.categories[0].id
    planner = addTask(
      planner,
      {
        listId,
        title: '  Revise   physics  ',
        notes: 'chapter 4\nproblems 1-9',
        priority: 'high',
        categoryId: catId,
        dueDate: TODAY,
        dueTime: '17:00',
        reminderMinutes: 15,
        recurrence: 'weekly',
        tags: ['Exam', '#school'],
        subtasks: [{ title: 'flashcards' }],
      },
      NOW.toISOString(),
    ).planner
    planner = addBlock(
      planner,
      { title: 'Study block', kind: 'study', days: [1, 3], start: 18 * 60, duration: 90, reminderMinutes: 10 },
      NOW.toISOString(),
    ).planner
    const copy = sanitizePlanner(JSON.parse(JSON.stringify(planner)))
    assert.deepEqual(copy, planner)
    assert.equal(validateSideQuestState(stateWith(JSON.parse(JSON.stringify(planner)))).ok, true)
  })
})

describe('quick add parsing', () => {
  it('pulls priority, tags and dates out of the sentence', () => {
    const result = parseQuickAdd('read chapter 4 !high #study #exam @tomorrow', TODAY)
    assert.deepEqual(result, { title: 'read chapter 4', priority: 'high', tags: ['study', 'exam'], dueDate: '2026-06-26' })
  })

  it('understands short priority marks, weekday tokens and explicit dates', () => {
    assert.equal(parseQuickAdd('essay !! @fri', TODAY)?.priority, 'medium')
    assert.equal(parseQuickAdd('essay !! @fri', TODAY)?.dueDate, '2026-06-26')
    assert.equal(parseQuickAdd('essay ! @2026-07-01', TODAY)?.dueDate, '2026-07-01')
    assert.equal(parseQuickAdd('essay !low @today', TODAY)?.priority, 'low')
    assert.equal(parseQuickAdd('essay @someday', TODAY)?.title, 'essay @someday')
  })

  it('rejects token-only input and ignores duplicate tags', () => {
    assert.equal(parseQuickAdd('!high #tag @tomorrow', TODAY), null)
    assert.deepEqual(parseQuickAdd('plan week #home #home', TODAY)?.tags, ['home'])
  })

  it('quickAddTask stores the parsed fields and can default to today', () => {
    const planner = createInitialPlanner(NOW)
    const listId = planner.lists[0].id
    const added = quickAddTask(planner, listId, 'call mum #family', NOW)
    assert.ok(added)
    assert.equal(added.result.dueDate, '')
    const task = added.planner.tasks[0]
    assert.equal(task.title, 'call mum')
    assert.deepEqual(task.tags, ['family'])
    assert.equal(task.dueDate, '')
    const dated = quickAddTask(planner, listId, 'pay fees', NOW, TODAY)
    assert.equal(dated?.planner.tasks.find((item) => item.title === 'pay fees')?.dueDate, TODAY)
  })
})

describe('lists and categories', () => {
  it('rejects empty and duplicate names and guards the last list', () => {
    let planner = createInitialPlanner(NOW)
    assert.equal(addList(planner, { name: '  ' }).id, '')
    assert.equal(addList(planner, { name: 'my day' }).id, '')
    const added = addList(planner, { name: 'Work', color: 'sun' }, NOW.toISOString())
    assert.ok(added.id)
    planner = added.planner
    while (planner.lists.length > 1) planner = deleteList(planner, planner.lists[planner.lists.length - 1].id)
    const last = planner.lists[0].id
    assert.equal(deleteList(planner, last), planner)
    assert.equal(planner.lists.length, 1)
  })

  it('deleting a list removes its tasks, deleting a category only unlinks', () => {
    let planner = createInitialPlanner(NOW)
    const category = addCategory(planner, { name: 'Reading', color: 'sky' }, NOW.toISOString())
    planner = category.planner
    const list = addList(planner, { name: 'Temp', color: 'coral' }, NOW.toISOString())
    planner = addTask(list.planner, { listId: list.id, title: 'temp task', categoryId: category.id }).planner
    planner = addTask(planner, { listId: planner.lists[0].id, title: 'keep me', categoryId: category.id }).planner
    planner = deleteList(planner, list.id)
    assert.equal(planner.tasks.length, 1)
    assert.equal(planner.tasks[0].title, 'keep me')

    planner = addBlock(planner, { title: 'Read', categoryId: category.id, days: [4], start: 600, duration: 30 }).planner
    planner = deleteCategory(planner, category.id)
    assert.equal(planner.tasks[0].categoryId, '')
    assert.equal(planner.blocks[0].categoryId, '')
    assert.equal(planner.blocks[0].color, 'sky')
  })
})

describe('tasks', () => {
  it('adds new tasks to the top of their list and clamps input', () => {
    let planner = createInitialPlanner(NOW)
    const listId = planner.lists[0].id
    planner = addTask(planner, { listId, title: 'first' }, NOW.toISOString()).planner
    planner = addTask(planner, { listId, title: '   second   ' }, NOW.toISOString()).planner
    const titles = planner.tasks
      .filter((task) => task.listId === listId)
      .sort((a, b) => a.order - b.order)
      .map((task) => task.title)
    assert.deepEqual(titles, ['second', 'first'])
    assert.equal(addTask(planner, { listId, title: '   ' }).id, '')
  })

  it('recurrence advances moves forward and skips weekends for weekdays', () => {
    assert.equal(nextRecurrenceKey(TODAY, 'daily'), '2026-06-26')
    assert.equal(nextRecurrenceKey('2026-06-26', 'weekdays'), '2026-06-29')
    assert.equal(nextRecurrenceKey(TODAY, 'weekly'), '2026-07-02')
    assert.equal(nextRecurrenceKey('2026-01-31', 'monthly'), '2026-02-28')
  })

  it('completing a recurring task spawns the next occurrence and logs progress', () => {
    let planner = createInitialPlanner(NOW)
    const listId = planner.lists[0].id
    planner = addTask(planner, { listId, title: 'stretch', recurrence: 'daily', dueDate: TODAY, subtasks: [{ title: 'neck' }] }, NOW.toISOString()).planner
    const taskId = planner.tasks[0].id
    planner = toggleSubtask(planner, taskId, planner.tasks[0].subtasks[0].id, NOW.toISOString())
    assert.equal(planner.tasks[0].subtasks[0].done, true)

    const completed = toggleTask(planner, taskId, NOW)
    assert.equal(completed.done, true)
    planner = completed.planner
    assert.equal(planner.tasks.length, 2)
    assert.equal(planner.doneLog[TODAY], 1)
    const root = planner.tasks.find((task) => task.id === taskId)
    const next = planner.tasks.find((task) => task.id === root?.nextId)
    assert.ok(root && next)
    assert.equal(root.done, true)
    assert.equal(next.done, false)
    assert.equal(next.dueDate, '2026-06-26')
    assert.equal(next.subtasks[0].done, false)

    const undone = toggleTask(planner, taskId, NOW)
    assert.equal(undone.done, false)
    planner = undone.planner
    assert.equal(planner.tasks.length, 1)
    assert.equal(planner.tasks[0].done, false)
    assert.equal(planner.tasks[0].nextId, undefined)
    assert.equal(planner.doneLog[TODAY], undefined)
  })

  it('one-off tasks complete and un-complete without spawning copies', () => {
    let planner = createInitialPlanner(NOW)
    const added = addTask(planner, { listId: planner.lists[0].id, title: 'send form', dueDate: TODAY }, NOW.toISOString())
    planner = added.planner
    planner = toggleTask(planner, added.id, NOW).planner
    assert.equal(planner.tasks.length, 1)
    assert.equal(planner.tasks[0].done, true)
    assert.equal(planner.doneLog[TODAY], 1)
    planner = toggleTask(planner, added.id, NOW).planner
    assert.equal(planner.tasks[0].done, false)
    assert.equal(planner.doneLog[TODAY], undefined)
  })

  it('updateTask keeps time/reminder invariants and handles recurrence defaults', () => {
    let planner = createInitialPlanner(NOW)
    const added = addTask(planner, { listId: planner.lists[0].id, title: 'lab report', dueDate: TODAY, dueTime: '17:00', reminderMinutes: 30 }, NOW.toISOString())
    planner = added.planner
    planner = updateTask(planner, added.id, { dueDate: '' })
    assert.equal(planner.tasks[0].dueDate, '')
    assert.equal(planner.tasks[0].dueTime, '')
    assert.equal(planner.tasks[0].reminderMinutes, -1)
    planner = updateTask(planner, added.id, { recurrence: 'daily' }, TODAY)
    assert.equal(planner.tasks[0].dueDate, TODAY)
    planner = updateTask(planner, added.id, { title: '   ' })
    assert.equal(planner.tasks[0].title, 'lab report')
    planner = updateTask(planner, added.id, { categoryId: 'ghost' })
    assert.equal(planner.tasks[0].categoryId, '')
  })

  it('reorders active tasks and keeps completed ones at the bottom', () => {
    let planner = createInitialPlanner(NOW)
    const listId = planner.lists[0].id
    for (const title of ['a', 'b', 'c']) planner = addTask(planner, { listId, title }, NOW.toISOString()).planner
    const [a, b, c] = planner.tasks.map((task) => task.id)
    planner = toggleTask(planner, b, NOW).planner
    planner = reorderTasks(planner, listId, [c, a])
    const ordered = planner.tasks.filter((task) => task.listId === listId).sort((x, y) => x.order - y.order).map((task) => task.title)
    assert.deepEqual(ordered, ['c', 'a', 'b'])
  })

  it('moves a task between days, manages subtasks and tags', () => {
    let planner = createInitialPlanner(NOW)
    const added = addTask(planner, { listId: planner.lists[0].id, title: 'draft', dueDate: TODAY, tags: ['writing'] }, NOW.toISOString())
    planner = added.planner
    planner = moveTaskToDate(planner, added.id, '2026-07-01')
    assert.equal(planner.tasks[0].dueDate, '2026-07-01')
    planner = addSubtask(planner, added.id, 'outline')
    assert.equal(planner.tasks[0].subtasks.length, 1)
    const subId = planner.tasks[0].subtasks[0].id
    planner = toggleSubtask(planner, added.id, subId)
    assert.equal(planner.tasks[0].subtasks[0].done, true)
    assert.deepEqual(allTags(planner), [{ tag: 'writing', count: 1 }])
    planner = removeTagEverywhere(planner, '#writing')
    assert.deepEqual(planner.tasks[0].tags, [])
  })
})

describe('timetable', () => {
  it('creates blocks with sensible defaults and validates schedule targets', () => {
    let planner = createInitialPlanner(NOW)
    assert.equal(addBlock(planner, { title: '', days: [1], start: 600, duration: 60 }).id, '')
    assert.equal(addBlock(planner, { title: 'floating', days: [], start: 600, duration: 60 }).id, '')
    const added = addBlock(planner, { title: '  Deep work ', kind: 'study', days: [4, 1, 4], start: 600, duration: 90 }, NOW.toISOString())
    planner = added.planner
    const block = planner.blocks[0]
    assert.equal(block.title, 'Deep work')
    assert.equal(block.color, 'lavender')
    assert.deepEqual(block.days, [1, 4])
    assert.equal(block.date, '')
    const clamped = addBlock(planner, { title: 'too late', date: TODAY, start: 1400, duration: 100 })
    assert.ok(clamped.id)
    assert.equal(clamped.planner.blocks.find((item) => item.id === clamped.id)?.duration, 40)
  })

  it('switches cleanly between weekly and one-date schedules', () => {
    let planner = addBlock(createInitialPlanner(NOW), { title: 'Gym', kind: 'activity', days: [1, 3, 5], start: 7 * 60, duration: 60 }).planner
    const id = planner.blocks[0].id
    planner = updateBlock(planner, id, { date: TODAY })
    assert.equal(planner.blocks[0].date, TODAY)
    assert.deepEqual(planner.blocks[0].days, [])
    planner = updateBlock(planner, id, { days: [2, 4] })
    assert.equal(planner.blocks[0].date, '')
    assert.deepEqual(planner.blocks[0].days, [2, 4])
    assert.deepEqual(updateBlock(planner, id, { days: [] }), planner)
    planner = updateBlock(planner, id, { duration: 2000 })
    assert.equal(planner.blocks[0].duration, 1440 - planner.blocks[0].start)
  })

  it('finds occurrences on dates and lays out overlapping blocks in lanes', () => {
    let planner = createInitialPlanner(NOW)
    planner = addBlock(planner, { title: 'weekly', days: [4], start: 9 * 60, duration: 60 }).planner
    planner = addBlock(planner, { title: 'overlap', date: TODAY, start: 9 * 60 + 30, duration: 60 }).planner
    planner = addBlock(planner, { title: 'other day', date: '2026-06-26', start: 9 * 60, duration: 60 }).planner
    planner = addBlock(planner, { title: 'later', days: [4], start: 11 * 60, duration: 60 }).planner
    const today = blocksOnDate(planner, TODAY)
    assert.deepEqual(today.map((block) => block.title), ['weekly', 'overlap', 'later'])
    const laidOut = layoutDayBlocks(today)
    assert.equal(laidOut.find((item) => item.block.title === 'weekly')?.lanes, 2)
    assert.equal(laidOut.find((item) => item.block.title === 'overlap')?.lanes, 2)
    assert.equal(laidOut.find((item) => item.block.title === 'later')?.lanes, 1)
    assert.equal(blocksOnDate(planner, '2026-06-26').length, 1)
    assert.equal(blocksOverlapping(planner, { start: 9 * 60 + 45, duration: 60, days: [], date: TODAY }).length, 2)
  })

  it('reschedules blocks by time and by day, snapping to the slot size', () => {
    let planner = addBlock(createInitialPlanner(NOW), { title: 'Class', days: [1], start: 9 * 60, duration: 60 }, NOW.toISOString()).planner
    const id = planner.blocks[0].id
    planner = moveBlock(planner, id, { start: 10 * 60 + 7 })
    assert.equal(planner.blocks[0].start, 10 * 60)
    planner = moveBlock(planner, id, { start: 10 * 60 + 16 })
    assert.equal(planner.blocks[0].start, 10 * 60 + 30)
    planner = moveBlock(planner, id, { weekday: 3 })
    assert.deepEqual(planner.blocks[0].days, [3])
    planner = moveBlock(planner, id, { start: 1430 })
    assert.equal(planner.blocks[0].start, 1380)
    // Multi-day blocks keep their weekday set when dragged to another column.
    planner = updateBlock(planner, id, { days: [1, 3] })
    planner = moveBlock(planner, id, { weekday: 5, start: 9 * 60 })
    assert.deepEqual(planner.blocks[0].days, [1, 3])
    // One-off blocks follow the column's date.
    planner = updateBlock(planner, id, { date: TODAY })
    planner = moveBlock(planner, id, { date: '2026-06-26' })
    assert.equal(planner.blocks[0].date, '2026-06-26')
  })
})

describe('settings, calendar and progress helpers', () => {
  it('clamps settings so the grid always makes sense', () => {
    const planner = updateSettings(createInitialPlanner(NOW), { startHour: 20, endHour: 10, slotMinutes: 45, weekStartsOn: 0, timeFormat: '24h', defaultView: 'calendar' })
    assert.equal(planner.settings.startHour, 20)
    assert.equal(planner.settings.endHour, 22)
    assert.equal(planner.settings.slotMinutes, 30)
    assert.equal(planner.settings.weekStartsOn, 0)
    assert.equal(planner.settings.timeFormat, '24h')
    assert.equal(planner.settings.defaultView, 'calendar')
  })

  it('builds week and month grids for either week start', () => {
    assert.equal(weekdayOfKey(TODAY), 4)
    const mondayWeek = weekKeys(TODAY, 1)
    assert.equal(mondayWeek[0], '2026-06-22')
    assert.equal(mondayWeek[6], '2026-06-28')
    const sundayWeek = weekKeys(TODAY, 0)
    assert.equal(sundayWeek[0], '2026-06-21')
    const grid = monthGridKeys(2026, 5, 1)
    assert.equal(grid.length, 42)
    assert.equal(weekdayOfKey(grid[0]), 1)
    assert.ok(grid.includes(TODAY))
    const sundayGrid = monthGridKeys(2026, 5, 0)
    assert.equal(weekdayOfKey(sundayGrid[0]), 0)
  })

  it('formats clock labels in both formats', () => {
    assert.equal(formatMinutes(0, '12h'), '12:00 am')
    assert.equal(formatMinutes(13 * 60 + 30, '12h'), '1:30 pm')
    assert.equal(formatMinutes(13 * 60 + 30, '24h'), '13:30')
  })

  it('summarises today, the week and planned time for the dashboard', () => {
    let planner = createInitialPlanner(NOW)
    const listId = planner.lists[0].id
    planner = addTask(planner, { listId, title: 'today 1', dueDate: TODAY }, NOW.toISOString()).planner
    planner = addTask(planner, { listId, title: 'today 2', dueDate: TODAY }, NOW.toISOString()).planner
    planner = addTask(planner, { listId, title: 'late', dueDate: addDaysKey(TODAY, -2) }, NOW.toISOString()).planner
    planner = addTask(planner, { listId, title: 'later', dueDate: addDaysKey(TODAY, 3) }, NOW.toISOString()).planner
    planner = addBlock(planner, { title: 'study', days: [4], start: 18 * 60, duration: 90 }).planner
    planner = addBlock(planner, { title: 'gym', date: TODAY, start: 7 * 60, duration: 45 }).planner
    const first = planner.tasks.find((task) => task.title === 'today 1')
    assert.ok(first)
    planner = toggleTask(planner, first.id, NOW).planner

    const progress = plannerProgress(planner, TODAY)
    assert.equal(progress.todayDone, 1)
    assert.equal(progress.todayRemaining, 2)
    assert.equal(progress.todayPercent, 33)
    assert.equal(progress.overdueCount, 1)
    assert.equal(progress.plannedMinutesToday, 135)
    assert.equal(progress.blocksToday, 2)
    assert.equal(progress.weekDone, 1)
    assert.equal(progress.week.length, 7)
    assert.equal(progress.week[6].day, TODAY)
    assert.equal(progress.activeTotal, 3)
  })
})

describe('reminders', () => {
  it('fires task reminders inside the trailing window only and skips done tasks', () => {
    let planner = addTask(createInitialPlanner(NOW), {
      listId: createInitialPlanner(NOW).lists[0].id,
      title: 'submit form',
      dueDate: TODAY,
      dueTime: '17:00',
      reminderMinutes: 15,
    }, NOW.toISOString()).planner
    const dueAt = new Date(2026, 5, 25, 16, 45, 0)
    const early = collectPlannerReminders(planner, new Date(2026, 5, 25, 16, 44, 0))
    assert.equal(early.length, 0)
    const onTime = collectPlannerReminders(planner, new Date(2026, 5, 25, 16, 50, 0))
    assert.equal(onTime.length, 1)
    assert.equal(onTime[0].kind, 'task')
    assert.equal(onTime[0].title, 'submit form')
    assert.equal(dueAt.getMinutes(), 45)
    const stale = collectPlannerReminders(planner, new Date(2026, 5, 25, 17, 10, 0))
    assert.equal(stale.length, 0)
    const donePlanner = toggleTask(planner, planner.tasks[0].id, new Date(2026, 5, 25, 16, 50, 0)).planner
    assert.equal(collectPlannerReminders(donePlanner, new Date(2026, 5, 25, 16, 50, 0)).length, 0)
  })

  it('fires block reminders on the current or next occurrence', () => {
    const planner = addBlock(createInitialPlanner(NOW), { title: 'Physics', days: [4], start: 18 * 60, duration: 60, reminderMinutes: 0 }).planner
    assert.equal(collectPlannerReminders(planner, new Date(2026, 5, 25, 18, 5, 0)).length, 1)
    assert.equal(collectPlannerReminders(planner, new Date(2026, 5, 25, 18, 30, 0)).length, 0)
    // 18:02 on the following Thursday is picked up again as a new occurrence.
    const nextWeek = collectPlannerReminders(planner, new Date(2026, 6, 2, 18, 2, 0))
    assert.equal(nextWeek.length, 1)
    assert.notEqual(nextWeek[0].key, collectPlannerReminders(planner, new Date(2026, 5, 25, 18, 2, 0))[0].key)
  })

  it('never fires reminders that are switched off', () => {
    let planner = addTask(createInitialPlanner(NOW), { listId: createInitialPlanner(NOW).lists[0].id, title: 'quiet', dueDate: TODAY, dueTime: '17:00', reminderMinutes: -1 }, NOW.toISOString()).planner
    planner = addBlock(planner, { title: 'quiet block', days: [4], start: 17 * 60, duration: 30, reminderMinutes: -1 }).planner
    assert.equal(collectPlannerReminders(planner, new Date(2026, 5, 25, 17, 0, 0)).length, 0)
  })
})

describe('server-side planner validation', () => {
  it('accepts legacy documents without a planner and documents with one', () => {
    assert.equal(validateSideQuestState(stateWith(undefined)).ok, true)
    const legacy = stateWith(undefined)
    delete (legacy as { planner?: unknown }).planner
    assert.equal(validateSideQuestState(legacy).ok, true)
    assert.equal(validateSideQuestState(stateWith(createInitialPlanner(NOW))).ok, true)
  })

  it('rejects malformed planner payloads', () => {
    const base = () => sanitizePlanner(createInitialPlanner(NOW))
    const cases: [string, unknown][] = []
    let planner = base()
    cases.push(['not an object', 'planner'])
    cases.push(['bad colour', { ...planner, lists: [{ ...planner.lists[0], color: '<script>' }] }])
    cases.push(['duplicate task id', { ...planner, tasks: [1, 2].map(() => ({ id: 'dup', listId: planner.lists[0].id, title: 'x', notes: '', done: false, priority: 'none', categoryId: '', dueDate: '', dueTime: '', reminderMinutes: -1, recurrence: 'none', tags: [], subtasks: [], createdAt: NOW.toISOString(), order: 0 })) }])
    cases.push(['unknown list', { ...planner, tasks: [{ id: 't1', listId: 'ghost', title: 'x', notes: '', done: false, priority: 'none', categoryId: '', dueDate: '', dueTime: '', reminderMinutes: -1, recurrence: 'none', tags: [], subtasks: [], createdAt: NOW.toISOString(), order: 0 }] }])
    cases.push(['bad due date', { ...planner, tasks: [{ ...taskWith(planner), dueDate: '2026-02-31' }] }])
    cases.push(['bad priority', { ...planner, tasks: [{ ...taskWith(planner), priority: 'urgent' }] }])
    cases.push(['too many tags', { ...planner, tasks: [{ ...taskWith(planner), tags: Array.from({ length: 13 }, (_, index) => `t${index}`) }] }])
    cases.push(['bad reminder', { ...planner, tasks: [{ ...taskWith(planner), reminderMinutes: 7 }] }])
    cases.push(['block without days', { ...planner, blocks: [{ ...blockWith(planner), days: [], date: '' }] }])
    cases.push(['block past midnight', { ...planner, blocks: [{ ...blockWith(planner), start: 900, duration: 600 }] }])
    cases.push(['invalid settings', { ...planner, settings: { ...planner.settings, weekStartsOn: 2 } }])
    cases.push(['bad progress entry', { ...planner, doneLog: { [TODAY]: -1 } }])
    cases.push(['too many lists', { ...planner, lists: Array.from({ length: 41 }, (_, index) => ({ ...planner.lists[0], id: `l${index}` })) }])
    planner = base()
    for (const [label, value] of cases) {
      assert.equal(validateSideQuestState(stateWith(value)).ok, false, label)
    }
  })

  it('caps task count', () => {
    const planner = sanitizePlanner(createInitialPlanner(NOW))
    const task = taskWith(planner)
    const tasks = Array.from({ length: 2001 }, (_, index) => ({ ...task, id: `t${index}`, order: index }))
    assert.equal(validateSideQuestState(stateWith({ ...planner, tasks })).ok, false)
  })
})

function taskWith(planner: ReturnType<typeof sanitizePlanner>) {
  return {
    id: 't1',
    listId: planner.lists[0].id,
    title: 'x',
    notes: '',
    done: false,
    priority: 'none',
    categoryId: '',
    dueDate: '',
    dueTime: '',
    reminderMinutes: -1,
    recurrence: 'none',
    tags: [],
    subtasks: [],
    createdAt: NOW.toISOString(),
    order: 0,
  }
}

function blockWith(planner: ReturnType<typeof sanitizePlanner>) {
  return {
    id: 'b1',
    title: 'x',
    note: '',
    kind: 'study',
    categoryId: '',
    color: 'lavender',
    days: [4],
    date: '',
    start: 600,
    duration: 60,
    reminderMinutes: -1,
    createdAt: NOW.toISOString(),
  }
}
