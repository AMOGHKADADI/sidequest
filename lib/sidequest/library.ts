export type QuestDomain = 'study' | 'money' | 'body' | 'creative' | 'career' | 'irl' | 'chaos' | 'home'

export type FeedFilter = 'For You' | 'IRL' | 'Chaos'

export type QuestTone = 'lavender' | 'paper' | 'coral'

export type QuestIcon =
  | 'scroll'
  | 'mail'
  | 'wallet'
  | 'footprints'
  | 'pen'
  | 'spark'
  | 'phone'
  | 'cup'
  | 'broom'
  | 'ghost'
  | 'repeat'
  | 'cap'

export interface Quest {
  id: string
  title: string
  premise: string
  domain: QuestDomain
  filters: FeedFilter[]
  icon: QuestIcon
  effort: string
  tone: QuestTone
  steps: string[]
  /** True for quests the user created themselves. */
  yours?: boolean
}

export const FEED_FILTERS: readonly FeedFilter[] = ['For You', 'IRL', 'Chaos']

export const DOMAIN_LABELS: Record<QuestDomain, string> = {
  study: 'Study',
  money: 'Money',
  body: 'Body',
  creative: 'Creative',
  career: 'Career',
  irl: 'IRL',
  chaos: 'Chaos',
  home: 'Home',
}

/**
 * Authored launch library from the SideQuest 2027 blueprint. Copy is specific,
 * measurable and never shaming. Organic quests only — sponsored content is
 * never mixed into this list.
 */
export const LIBRARY_QUESTS: readonly Quest[] = [
  {
    id: 'touch-grass',
    title: 'touch grass before 4pm',
    premise: 'yes, literally. outside. sun on face.',
    domain: 'irl',
    filters: ['For You', 'IRL'],
    icon: 'footprints',
    effort: '10 min',
    tone: 'lavender',
    steps: ['go outside', 'pick a direction', 'walk for 10 minutes', 'notice one thing that is not a screen'],
  },
  {
    id: 'finish-the-thing',
    title: "finish the thing you've been avoiding",
    premise: 'you know exactly what it is.',
    domain: 'chaos',
    filters: ['For You', 'Chaos'],
    icon: 'ghost',
    effort: '25 min',
    tone: 'paper',
    steps: ['name the thing out loud', 'set a 25-minute timer', 'do the ugliest possible version', 'stop when the timer stops'],
  },
  {
    id: 'n0-spend',
    title: 'n0 spend day',
    premise: 'no impulse buys. no “it’s only ₹200”. just discipline.',
    domain: 'money',
    filters: ['For You', 'Chaos'],
    icon: 'wallet',
    effort: 'all day',
    tone: 'coral',
    steps: ['delete the saved card from your phone', 'eat what is already at home', 'wait 24 hours before any non-essential cart'],
  },
  {
    id: 'scary-email',
    title: 'send the scary email',
    premise: 'it gets easier after you press send.',
    domain: 'career',
    filters: ['For You', 'IRL'],
    icon: 'mail',
    effort: '10 min',
    tone: 'paper',
    steps: ['open a blank draft', 'write three sentences, no overthinking', 'read it once', 'send it'],
  },
  {
    id: 'twelve-questions',
    title: 'do 12 questions before opening reels',
    premise: 'specific and measurable. reels can wait 20 minutes.',
    domain: 'study',
    filters: ['For You'],
    icon: 'scroll',
    effort: '20 min',
    tone: 'lavender',
    steps: ['phone in another room', 'open the question bank', 'do 12 questions', 'mark the ones you got wrong'],
  },
  {
    id: 'one-concept',
    title: '25-minute side quest: one concept, no tab-hopping',
    premise: 'one tab, one concept, one timer. the tabs are lying to you.',
    domain: 'study',
    filters: ['For You'],
    icon: 'cap',
    effort: '25 min',
    tone: 'paper',
    steps: ['pick exactly one concept', 'close every other tab', 'start a 25-minute focus session', 'write one line about what clicked'],
  },
  {
    id: 'check-money',
    title: "check where this week's money went",
    premise: 'awareness, not judgement.',
    domain: 'money',
    filters: ['For You', 'IRL'],
    icon: 'wallet',
    effort: '10 min',
    tone: 'coral',
    steps: ['open your transactions', 'group this week by category', 'notice one surprising number', 'log it in money — no judgement'],
  },
  {
    id: 'ugly-first-draft',
    title: 'make the ugly first draft',
    premise: "it's supposed to be bad. that's the point.",
    domain: 'creative',
    filters: ['For You', 'Chaos'],
    icon: 'pen',
    effort: '20 min',
    tone: 'paper',
    steps: ['set a 20-minute timer', 'no deleting anything', 'stop when the timer ends', 'call it draft zero'],
  },
  {
    id: 'water',
    title: 'drink water. yes, right now.',
    premise: 'the dehydration arc ends today.',
    domain: 'body',
    filters: ['For You', 'IRL'],
    icon: 'cup',
    effort: '1 min',
    tone: 'lavender',
    steps: ['stand up', 'fill a glass', 'drink it', 'refill it for later'],
  },
  {
    id: 'one-surface',
    title: 'clean one surface you keep ignoring',
    premise: 'just one. we are not deep-cleaning the whole room.',
    domain: 'home',
    filters: ['IRL'],
    icon: 'broom',
    effort: '8 min',
    tone: 'paper',
    steps: ['pick one surface', 'set an 8-minute timer', 'clear it completely', 'stop when the timer ends'],
  },
  {
    id: 'text-back',
    title: 'text back the person you keep meaning to',
    premise: 'three sentences max. you can do three sentences.',
    domain: 'irl',
    filters: ['For You', 'IRL'],
    icon: 'phone',
    effort: '3 min',
    tone: 'coral',
    steps: ['open the chat', 'type three honest sentences', 'press send'],
  },
  {
    id: 'open-assignment',
    title: 'open the assignment. just open it.',
    premise: "you don't have to finish it. just open the file.",
    domain: 'study',
    filters: ['For You', 'Chaos'],
    icon: 'scroll',
    effort: '2 min',
    tone: 'paper',
    steps: ['open the file', 'read the first line', 'write today’s date on it', 'you are done — for now'],
  },
  {
    id: 'dish',
    title: 'do the dish you keep walking past',
    premise: 'the sink is not a storage unit.',
    domain: 'home',
    filters: ['IRL', 'Chaos'],
    icon: 'broom',
    effort: '5 min',
    tone: 'lavender',
    steps: ['pick the one dish', 'wash it', 'put it away'],
  },
  {
    id: 'brain-dump',
    title: '10-minute brain dump, no editing',
    premise: 'get it out of your head and onto the page.',
    domain: 'creative',
    filters: ['For You'],
    icon: 'pen',
    effort: '10 min',
    tone: 'paper',
    steps: ['open a note', 'write for 10 minutes', 'do not fix typos', 'close it when the timer ends'],
  },
  {
    id: 'cancel-sub',
    title: 'cancel the subscription you forgot about',
    premise: 'future-you would like their money back.',
    domain: 'money',
    filters: ['For You', 'Chaos'],
    icon: 'repeat',
    effort: '10 min',
    tone: 'coral',
    steps: ['find the subscription you forgot about', 'open the cancel page', 'cancel it', 'screenshot the confirmation'],
  },
  {
    id: 'screenshots',
    title: 'delete 47 unneeded screenshots',
    premise: 'your gallery is a crime scene.',
    domain: 'chaos',
    filters: ['Chaos'],
    icon: 'spark',
    effort: '5 min',
    tone: 'paper',
    steps: ['open the gallery', 'delete anything you cannot remember saving', 'stop at 47 or when your thumb hurts'],
  },
  {
    id: 'first-two-pages',
    title: 'read the first two pages',
    premise: 'not the whole chapter. just two pages.',
    domain: 'study',
    filters: ['For You'],
    icon: 'cap',
    effort: '5 min',
    tone: 'lavender',
    steps: ['open the book or PDF', 'set a 5-minute timer', 'read two pages', 'close it — that counts'],
  },
]

export function libraryQuestById(id: string): Quest | undefined {
  return LIBRARY_QUESTS.find((quest) => quest.id === id)
}

export const USER_QUEST_TONES: readonly QuestTone[] = ['lavender', 'paper', 'coral']

export function userQuestTone(index: number): QuestTone {
  return USER_QUEST_TONES[index % USER_QUEST_TONES.length]
}
