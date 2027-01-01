import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { addBlock, addCategory, addTask, createInitialPlanner, toggleTask } from '../lib/sidequest/planner'
import {
  buildListShare,
  buildTimetableShare,
  buildTodayShare,
  describeShare,
  sanitizeShareSnapshot,
  shareAuthorName,
  shareTimeRange,
} from '../lib/sidequest/share'

const TODAY = '2026-06-25' // Thursday
const AUTHOR = 'Maya'

function seededPlanner() {
  let planner = createInitialPlanner(new Date('2026-06-01T09:00:00.000Z'))
  const listId = planner.lists[0].id
  const { planner: withCategory, id: categoryId } = addCategory(planner, { name: 'Revision', color: 'lavender' })

  const first = addTask(
    withCategory,
    {
      listId,
      title: 'Read chapter 4',
      notes: 'secret personal note that must never be shared',
      priority: 'high',
      categoryId,
      dueDate: TODAY,
      dueTime: '18:30',
      reminderMinutes: 15,
      tags: ['study', 'exam'],
      subtasks: [{ title: 'pages 40-60' }, { title: 'make flashcards', done: true }],
    },
    '2026-06-20T10:00:00.000Z',
  )
  const second = addTask(first.planner, { listId, title: 'Water the plants', priority: 'low' }, '2026-06-20T10:05:00.000Z')
  const third = addTask(second.planner, { listId, title: 'Book dentist', dueDate: '2026-07-04' }, '2026-06-20T10:06:00.000Z')

  const toggled = toggleTask(third.planner, second.id, new Date('2026-06-25T08:00:00.000Z'))
  const withBlock = addBlock(toggled.planner, { title: 'Math revision', kind: 'study', days: [1, 3], start: 16 * 60, duration: 90 })
  return { planner: withBlock.planner, listId, firstId: first.id, secondId: second.id, thirdId: third.id }
}

describe('share snapshots', () => {
  it('builds a list snapshot without private notes and reports real progress', () => {
    const { planner, listId } = seededPlanner()
    const snapshot = buildListShare(planner, listId, { author: AUTHOR, includeCompleted: true, today: TODAY })
    assert.ok(snapshot)
    assert.equal(snapshot.kind, 'list')
    assert.equal(snapshot.title, 'My Day')
    assert.equal(snapshot.tasks.length, 3)
    assert.equal(snapshot.stats.done, 1)
    assert.equal(snapshot.subtitle, '1 of 3 done')

    const shared = JSON.stringify(snapshot)
    assert.equal(shared.includes('secret personal note'), false)
    assert.equal(shared.includes('reminderMinutes'), false)

    const first = snapshot.tasks.find((task) => task.title === 'Read chapter 4')
    assert.ok(first)
    assert.equal(first.priority, 'high')
    assert.equal(first.category, 'Revision')
    assert.equal(first.dueDate, TODAY)
    assert.equal(first.subtasks.length, 2)
    assert.deepEqual(first.tags, ['study', 'exam'])
  })

  it('leaves completed tasks out when asked, but keeps the progress line', () => {
    const { planner, listId, secondId } = seededPlanner()
    const snapshot = buildListShare(planner, listId, { author: AUTHOR, includeCompleted: false, today: TODAY })
    assert.ok(snapshot)
    assert.equal(snapshot.tasks.length, 2)
    assert.equal(snapshot.tasks.some((task) => task.title === 'Water the plants'), false)
    assert.equal(snapshot.subtitle, '1 of 3 done')
    assert.equal(secondId.length > 0, true)
  })

  it('summarises a timetable across the days each block recurs', () => {
    const { planner } = seededPlanner()
    const snapshot = buildTimetableShare(planner, { author: AUTHOR, includeCompleted: true, today: TODAY })
    assert.equal(snapshot.kind, 'timetable')
    assert.equal(snapshot.blocks.length, 1)
    assert.equal(snapshot.stats.minutes, 180) // 90 minutes × Mon + Wed
    assert.equal(snapshot.subtitle, '1 block · 3h a week')
    assert.equal(snapshot.tasks.length, 0)
  })

  it("keeps today's snapshot to what is due today or overdue", () => {
    const { planner } = seededPlanner()
    const snapshot = buildTodayShare(planner, { author: AUTHOR, includeCompleted: true, today: TODAY })
    assert.equal(snapshot.kind, 'today')
    assert.equal(snapshot.title, 'Today’s plan')
    // Due today, plus the one ticked off today; the future-dated task stays private.
    assert.deepEqual(snapshot.tasks.map((task) => task.title), ['Read chapter 4', 'Water the plants'])
    assert.equal(snapshot.stats.done, 1)

    const activeOnly = buildTodayShare(planner, { author: AUTHOR, includeCompleted: false, today: TODAY })
    assert.deepEqual(activeOnly.tasks.map((task) => task.title), ['Read chapter 4'])
  })

  it('publishes only a first name', () => {
    assert.equal(shareAuthorName('Maya Patel'), 'Maya')
    assert.equal(shareAuthorName('   '), 'a sidequester')
    assert.equal(shareAuthorName(null), 'a sidequester')
    const { planner, listId } = seededPlanner()
    const snapshot = buildListShare(planner, listId, { author: shareAuthorName('Maya Patel'), includeCompleted: true, today: TODAY })
    assert.ok(snapshot)
    assert.equal(snapshot.author, 'Maya')
    assert.equal(describeShare(snapshot).startsWith('Maya shared'), true)
  })
})

describe('share sanitizer', () => {
  it('rebuilds only allowlisted fields and drops unknown payloads', () => {
    const cleaned = sanitizeShareSnapshot({
      version: 1,
      kind: 'list',
      title: '  Exam   week  ',
      subtitle: '4 of 9 done',
      author: 'Maya',
      tasks: [
        { title: 'Revise', done: true, priority: 'high', tags: ['#School', 'school'], notes: 'private', ownerId: 'user-123', extra: true },
        { title: '   ', done: false },
        { title: 'x'.repeat(400), extra: 'drop me' },
      ],
      blocks: [{ title: 'should not survive a list share', days: [1], start: 600, duration: 30 }],
      startHour: 999,
      endHour: -5,
      __proto__: { polluted: true },
    })
    assert.ok(cleaned)
    assert.equal(cleaned.title, 'Exam week')
    assert.equal(cleaned.tasks.length, 2)
    assert.equal(cleaned.tasks[0].done, true)
    assert.deepEqual(cleaned.tasks[0].tags, ['school'])
    assert.equal(cleaned.tasks[1].title.length, 160)
    assert.equal(cleaned.blocks.length, 0)
    assert.equal(JSON.stringify(cleaned).includes('private'), false)
    assert.equal(JSON.stringify(cleaned).includes('user-123'), false)
    assert.equal(cleaned.startHour <= 22 && cleaned.endHour >= cleaned.startHour + 2, true)
  })

  it('rejects documents that are not shareable snapshots', () => {
    assert.equal(sanitizeShareSnapshot(null), null)
    assert.equal(sanitizeShareSnapshot('hello'), null)
    assert.equal(sanitizeShareSnapshot({ kind: 'everything', title: 'Leak' }), null)
    assert.equal(sanitizeShareSnapshot({ kind: 'list', title: '   ' }), null)
    assert.equal(sanitizeShareSnapshot({ kind: 'timetable', title: 'Week' })?.tasks.length, 0)
  })

  it('formats block times for both clock styles', () => {
    assert.equal(shareTimeRange({ start: 16 * 60, duration: 90 }, '12h'), '4:00 pm – 5:30 pm')
    assert.equal(shareTimeRange({ start: 16 * 60 + 30, duration: 45 }, '24h'), '16:30 – 17:15')
  })
})
