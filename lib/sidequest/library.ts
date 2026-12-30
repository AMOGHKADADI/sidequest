export type DomainId = 'study' | 'money' | 'body' | 'creative' | 'friends' | 'gaming' | 'career' | 'irl'

export type QuestTone = 'lavender' | 'paper' | 'coral'

export type FeedFilter = 'For You' | 'IRL' | 'Chaos'

export type QuestIcon =
  | 'cap'
  | 'scroll'
  | 'book'
  | 'brain'
  | 'note'
  | 'pen'
  | 'spark'
  | 'music'
  | 'wallet'
  | 'coins'
  | 'chart'
  | 'repeat'
  | 'cup'
  | 'dumbbell'
  | 'heart'
  | 'moon'
  | 'sun'
  | 'footprints'
  | 'phone'
  | 'users'
  | 'mail'
  | 'gamepad'
  | 'trophy'
  | 'briefcase'
  | 'laptop'
  | 'broom'
  | 'house'
  | 'ghost'
  | 'timer'
  | 'check'
  | 'flame'
  | 'target'
  | 'bolt'
  | 'leaf'
  | 'star'

export interface DomainMeta {
  id: DomainId
  label: string
  blurb: string
  icon: QuestIcon
  /** The big title on Today's Arc when this domain leads the day. */
  arcTitle: string
  /** One line the onboarding shows when the domain is picked. */
  pick: string
}

export interface QuestTemplate {
  id: string
  domain: DomainId
  title: string
  premise: string
  effort: string
  tone: QuestTone
  icon: QuestIcon
  steps: string[]
  tags: Array<'irl' | 'chaos'>
}

export const FEED_FILTERS: readonly FeedFilter[] = ['For You', 'IRL', 'Chaos']

export const DOMAINS: readonly DomainMeta[] = [
  {
    id: 'study',
    label: 'Study',
    blurb: 'exams, notes, focus',
    icon: 'cap',
    arcTitle: 'LOCK IN ARC',
    pick: 'classes, exams, self-study',
  },
  {
    id: 'body',
    label: 'Body',
    blurb: 'move, eat, sleep',
    icon: 'dumbbell',
    arcTitle: 'MAIN CHARACTER ARC',
    pick: 'fitness, food, sleep',
  },
  {
    id: 'money',
    label: 'Money',
    blurb: 'save, spend less, earn',
    icon: 'wallet',
    arcTitle: 'GET MONEY ARC',
    pick: 'saving, no-spend days',
  },
  {
    id: 'creative',
    label: 'Creative',
    blurb: 'make stuff badly first',
    icon: 'pen',
    arcTitle: 'MAKE SOMETHING ARC',
    pick: 'art, writing, editing',
  },
  {
    id: 'friends',
    label: 'Friends',
    blurb: 'text back, show up',
    icon: 'users',
    arcTitle: 'TOUCH GRASS ARC',
    pick: 'people, plans, replying',
  },
  {
    id: 'gaming',
    label: 'Gaming',
    blurb: 'rank up without the tilt',
    icon: 'gamepad',
    arcTitle: 'GG ARC',
    pick: 'ranked, backlog, clips',
  },
  {
    id: 'career',
    label: 'Career',
    blurb: 'build, apply, ship',
    icon: 'briefcase',
    arcTitle: 'BOSS ARC',
    pick: 'skills, portfolio, jobs',
  },
  {
    id: 'irl',
    label: 'IRL',
    blurb: 'outside, room, sleep',
    icon: 'footprints',
    arcTitle: 'TOUCH GRASS ARC',
    pick: 'room, outside, routines',
  },
]

export const DOMAIN_MAP: Record<DomainId, DomainMeta> = Object.fromEntries(
  DOMAINS.map((domain) => [domain.id, domain]),
) as Record<DomainId, DomainMeta>

export const DOMAIN_IDS: readonly DomainId[] = DOMAINS.map((domain) => domain.id)

const t = (
  id: string,
  domain: DomainId,
  title: string,
  premise: string,
  effort: string,
  tone: QuestTone,
  icon: QuestIcon,
  steps: string[],
  tags: Array<'irl' | 'chaos'> = [],
): QuestTemplate => ({ id, domain, title, premise, effort, tone, icon, steps, tags })

/**
 * Daily quest pools. Each day rotates through these deterministically (see
 * lib/sidequest/plan.ts), so every user gets at least 10 fresh-but-stable
 * quests per day that match the domains they picked.
 */
export const DAY_TEMPLATES: Record<DomainId, readonly QuestTemplate[]> = {
  study: [
    t('lock-in-one', 'study', '25 min: one concept, zero tab-hopping', 'one tab, one concept, one timer.', '25 min', 'paper', 'cap', [
      'pick exactly one concept',
      'close every other tab',
      'start a 25-minute focus sprint',
      'write one line about what clicked',
    ]),
    t('twelve-questions', 'study', 'do 12 questions before opening reels', 'specific and measurable. reels can wait 20 minutes.', '20 min', 'lavender', 'scroll', [
      'put your phone in another room',
      'open the question bank',
      'do 12 questions',
      'mark the ones you got wrong',
    ]),
    t('first-two-pages', 'study', 'read the first two pages', 'not the whole chapter. just two pages.', '5 min', 'paper', 'book', [
      'open the book or PDF',
      'set a 5-minute timer',
      'read two pages',
      'close it — that counts',
    ]),
    t('open-assignment', 'study', 'open the assignment. just open it.', "you don't have to finish it. just open the file.", '2 min', 'paper', 'scroll', [
      'open the file',
      'read the first line',
      'write today’s date on it',
      'you are done — for now',
    ]),
    t('five-cards', 'study', 'make 5 flashcards from today’s class', '5 cards. that is the whole quest.', '10 min', 'lavender', 'note', [
      'pick 5 things you would forget',
      'write one question per card',
      'write the answer on the back',
      'test yourself once',
    ]),
    t('teach-out-loud', 'study', 'explain one topic out loud to nobody', 'if you can say it, you know it.', '5 min', 'paper', 'brain', [
      'pick the topic you fear most',
      'explain it like a teacher',
      'notice where you go quiet',
      're-read only that part',
    ]),
    t('desk-reset', 'study', 'reset your study desk in 5 minutes', 'a clean desk is a whole personality.', '5 min', 'lavender', 'broom', [
      'clear every cup',
      'stack the books you actually use',
      'hide your phone in a drawer',
      'sit down and start',
    ]),
    t('phone-sprint', 'study', '20-minute phone-in-another-room sprint', 'the group chat will survive.', '20 min', 'coral', 'timer', [
      'put your phone in another room',
      'pick one task you can see progress on',
      'work until the timer ends',
      'come back and log it',
    ]),
  ],
  money: [
    t('n0-spend', 'money', '₹0 spend day', 'no swiggy. no impulse. just discipline.', 'all day', 'coral', 'wallet', [
      'delete the saved card from your phone',
      'eat what is already at home',
      'wait 24 hours before any non-essential cart',
      'log it when you survive',
    ]),
    t('check-money', 'money', "check where this week's money went", 'awareness, not judgement.', '10 min', 'paper', 'chart', [
      'open your transactions',
      'group this week by category',
      'notice one surprising number',
      'log a money entry — no judgement',
    ]),
    t('cancel-sub', 'money', 'cancel the subscription you forgot about', 'future-you would like their money back.', '10 min', 'coral', 'repeat', [
      'find the subscription you forgot about',
      'open the cancel page',
      'cancel it',
      'screenshot the confirmation',
    ]),
    t('cart-24h', 'money', "add to cart. don't buy for 24 hours.", 'the cart can wait. your wallet cannot.', '2 min', 'lavender', 'wallet', [
      'find the thing you almost bought',
      'add it to the cart',
      'close the app',
      're-decide tomorrow',
    ]),
    t('log-every-spend', 'money', 'log every rupee you spend today', 'tiny numbers, full picture.', '5 min', 'paper', 'note', [
      'every time you pay, log it',
      'category: one word',
      'no guilt, just data',
      'look at the total before bed',
    ]),
    t('cook-one', 'money', 'make one meal instead of ordering', 'cheaper, and honestly? better.', '30 min', 'coral', 'cup', [
      'open what you already have',
      'pick the easiest thing to cook',
      'make it',
      'eat away from your screen',
    ]),
    t('cheaper-version', 'money', 'find the cheaper version before you buy', 'same thing. smaller price. icon energy.', '10 min', 'lavender', 'coins', [
      'name the thing you want',
      'search for one alternative',
      'compare the two prices',
      'pick deliberately',
    ]),
    t('first-move', 'money', 'move ₹100 to savings before you spend it', 'start the bag. even a tiny bag.', '2 min', 'paper', 'coins', [
      'open your savings pot',
      'move whatever you can spare',
      'even ₹10 counts',
      'screenshot the balance',
    ]),
  ],
  body: [
    t('water', 'body', 'drink water. yes, right now.', 'the dehydration arc ends today.', '1 min', 'lavender', 'cup', [
      'stand up',
      'fill a glass',
      'drink it',
      'refill it for later',
    ]),
    t('walk-10', 'body', '10-minute walk. outside. no headphones.', 'touch some ozone.', '10 min', 'paper', 'footprints', [
      'go outside',
      'pick a direction',
      'walk for 10 minutes',
      'notice one thing that is not a screen',
    ], ['irl']),
    t('twenty-pushups', 'body', '20 push-ups. knees allowed.', 'a tiny workout counts.', '5 min', 'coral', 'dumbbell', [
      'drop and do 5',
      'rest 20 seconds',
      'do 3 more rounds',
      'log it before you overthink it',
    ]),
    t('stretch-5', 'body', 'stretch for 5 minutes before bed', 'your shoulders have been holding secrets.', '5 min', 'lavender', 'heart', [
      'neck rolls, 30 seconds',
      'reach for the ceiling',
      'touch your toes — as far as your body goes',
      'once more',
    ]),
    t('lights-out', 'body', 'lights out before midnight', 'sleep is the cheat code.', 'all night', 'paper', 'moon', [
      'set an alarm for 11:30pm',
      'phone on the other side of the room',
      'screens off',
      'actually sleep',
    ]),
    t('one-real-meal', 'body', 'eat one actual meal today', 'not chips standing up. a plate.', '20 min', 'coral', 'cup', [
      'pick a real meal',
      'put it on a plate',
      'sit down',
      'no phone for the first 5 minutes',
    ]),
    t('ten-min-sun', 'body', '10 minutes of sunlight before noon', 'free serotonin. no subscription.', '10 min', 'lavender', 'sun', [
      'go outside or near a window',
      'no hat, no hood',
      '10 minutes',
      'come back inside',
    ], ['irl']),
    t('twenty-move', 'body', '20-minute workout: whatever you actually enjoy', 'movement, not punishment.', '20 min', 'paper', 'dumbbell', [
      'pick something you do not hate',
      'set a 20-minute timer',
      'move the whole time',
      'stop when it ends',
    ]),
  ],
  creative: [
    t('ugly-first-draft', 'creative', 'make the ugly first draft', "it's supposed to be bad. that's the point.", '20 min', 'paper', 'pen', [
      'set a 20-minute timer',
      'no deleting anything',
      'stop when the timer ends',
      'call it draft zero',
    ]),
    t('brain-dump', 'creative', '10-minute brain dump, no editing', 'get it out of your head and onto the page.', '10 min', 'lavender', 'note', [
      'open a note',
      'write for 10 minutes',
      'do not fix typos',
      'close it when the timer ends',
    ]),
    t('one-photo', 'creative', 'take one photo that looks like you feel', 'no caption. no filter. just shoot.', '5 min', 'coral', 'spark', [
      'look around you',
      'find one thing that matches your mood',
      'take the photo',
      'keep it for you',
    ]),
    t('for-you-only', 'creative', 'make something with zero posting it', 'for you only. no audience required.', '15 min', 'paper', 'pen', [
      'pick a small thing to make',
      'set a 15-minute timer',
      'make it badly',
      'send it to nobody',
    ]),
    t('three-ideas', 'creative', 'write 3 ideas you will probably never do', 'volume beats perfection.', '5 min', 'lavender', 'spark', [
      'open a note',
      'write idea one',
      'write two more, worse ones',
      'highlight your favourite',
    ]),
    t('learn-chord', 'creative', 'learn the first 4 chords of a song', 'the free trial of being a musician.', '15 min', 'coral', 'music', [
      'find a tutorial for the song',
      'learn chord one',
      'then two, three, four',
      'play them badly once',
    ]),
    t('rough-edit', 'creative', 'edit 5 minutes of whatever you made', 'shipped beats perfect.', '15 min', 'paper', 'pen', [
      'open your latest project',
      'pick the worst 5 minutes',
      'cut one thing',
      'export it',
    ]),
  ],
  friends: [
    t('text-back', 'friends', 'text back the person you keep meaning to', 'three sentences max. you can do three sentences.', '3 min', 'coral', 'phone', [
      'open the chat',
      'type three honest sentences',
      'press send',
    ], ['irl']),
    t('send-meme', 'friends', 'send someone a thing that reminded you of them', 'friendship is just remembering.', '2 min', 'lavender', 'phone', [
      'think of one person',
      'find one thing they would love',
      'send it with zero context',
    ], ['irl']),
    t('voice-note', 'friends', 'send a 30-second voice note', 'texting is for logistics. voice notes are for lore.', '3 min', 'paper', 'phone', [
      'pick one person',
      'hold the button',
      'talk for 30 seconds',
      'send it before you cringe',
    ], ['irl']),
    t('plan-it', 'friends', 'actually plan the hangout you keep floating', 'a date and a place. that is the whole task.', '10 min', 'lavender', 'users', [
      'pick a day',
      'pick a place',
      'send it to the group chat',
      'put it in events',
    ], ['irl']),
    t('one-compliment', 'friends', 'give one specific compliment today', 'specific is scary. do it anyway.', '1 min', 'coral', 'heart', [
      'think of one person',
      'say the specific thing',
      'do not add "no homo" or "anyway"',
    ], ['irl']),
    t('call-back', 'friends', 'call the family member you owe a call', 'ten minutes. they will talk for twenty.', '10 min', 'paper', 'phone', [
      'pick the person',
      'call — do not text first',
      'ask one real question',
      'say bye first',
    ], ['irl']),
  ],
  gaming: [
    t('one-ranked', 'gaming', 'one focused ranked round. no tilt-queueing.', 'stop while it is still fun.', '30 min', 'lavender', 'gamepad', [
      'warm up for 5 minutes',
      'play one focused game',
      'win or lose: stop',
      'log it',
    ]),
    t('aim-warmup', 'gaming', '10 minutes of aim practice before playing', 'warm up like you mean it.', '10 min', 'paper', 'target', [
      'open the range or aim trainer',
      '10 minutes, no music',
      'track one thing you improved',
      'close it',
    ]),
    t('vod-review', 'gaming', 'watch one clip of your own match', 'the replay is free coaching.', '10 min', 'coral', 'trophy', [
      'pick one death or loss',
      'watch it twice',
      'name one thing you would change',
      'queue again',
    ]),
    t('tilt-break', 'gaming', 'after 2 losses in a row: stand up, 5 min break', 'tilt is the real final boss.', '5 min', 'lavender', 'moon', [
      'lose twice? close the game',
      'stand up',
      'water + window for 5 minutes',
      'queue again only if you want to',
    ]),
    t('screen-free-hour', 'gaming', '1 hour of no-game time. anything else.', 'games are better when they are not everything.', '60 min', 'paper', 'timer', [
      'close the game',
      'hide the console or app',
      'do one thing with your hands or outside',
      'come back after an hour',
    ]),
    t('backlog-boss', 'gaming', 'beat one boss or finish one level on your backlog', 'the unfinished game haunts you.', '30 min', 'coral', 'ghost', [
      'open the game you abandoned',
      'no new saves',
      'play until one checkpoint or boss falls',
      'save and quit',
    ]),
    t('clip-idea', 'gaming', 'write one game idea or clip it. just for fun.', 'creators are players who press record.', '15 min', 'lavender', 'spark', [
      'take your best moment today',
      'clip it or write it down',
      'add one line of context',
      'keep it — no posting needed',
    ]),
  ],
  career: [
    t('scary-email', 'career', 'send the scary email', 'it gets easier after you press send.', '10 min', 'lavender', 'mail', [
      'open a blank draft',
      'write three sentences, no overthinking',
      'read it once',
      'send it',
    ]),
    t('portfolio-15', 'career', 'add one thing to your portfolio or resume', '15 minutes. one bullet or one link.', '15 min', 'paper', 'briefcase', [
      'open your resume or portfolio',
      'add one thing you actually did',
      'write it like a human',
      'save and close',
    ]),
    t('apply-one', 'career', 'apply to one thing before it feels ready', 'unready and applied beats ready and ignored.', '20 min', 'coral', 'briefcase', [
      'find one opening or form',
      'reuse your best draft',
      'fill it in',
      'hit submit',
    ]),
    t('dm-mentor', 'career', 'DM one person who does the job you want', 'worst case: no reply. best case: actual information.', '10 min', 'lavender', 'mail', [
      'find one person doing the job',
      'ask one specific question',
      'keep it under 4 lines',
      'send it',
    ]),
    t('fix-bio', 'career', 'fix one line of your bio or profile', 'tiny edit, big glow-up.', '5 min', 'paper', 'pen', [
      'open your profile',
      'find the line that sounds fake',
      'rewrite it in your own voice',
      'save it',
    ]),
    t('ship-tiny', 'career', 'ship the tiny version of your project today', 'done is a feature.', '25 min', 'coral', 'laptop', [
      'pick the smallest useful version',
      'cut everything else',
      'build it in 25 minutes',
      'send the link to one person',
    ]),
  ],
  irl: [
    t('touch-grass', 'irl', 'touch grass before 4pm', 'yes, literally.', '10 min', 'lavender', 'footprints', [
      'go outside',
      'pick a direction',
      'walk for 10 minutes',
      'notice one thing that is not a screen',
    ], ['irl']),
    t('one-surface', 'irl', 'clean one surface you keep ignoring', 'just one. we are not deep-cleaning the whole room.', '8 min', 'paper', 'broom', [
      'pick one surface',
      'set an 8-minute timer',
      'clear it completely',
      'stop when the timer ends',
    ], ['irl']),
    t('dish', 'irl', 'do the dish you keep walking past', 'the sink is not a storage unit.', '5 min', 'lavender', 'broom', [
      'pick the one dish',
      'wash it',
      'put it away',
    ], ['irl']),
    t('make-bed', 'irl', 'make your bed before your phone', 'first win of the day. 60 seconds.', '2 min', 'paper', 'house', [
      'do not unlock your phone first',
      'blanket up',
      'pillow straight',
      'that counts as a win',
    ], ['irl']),
    t('sky-five', 'irl', 'watch the sky for 5 minutes. no phone.', 'the sky is free content.', '5 min', 'coral', 'sun', [
      'go to a window or outside',
      'leave your phone behind',
      'look up for 5 minutes',
      'come back',
    ], ['irl']),
    t('bag-reset', 'irl', 'empty your bag: trash, keys, charger', 'future-you will not lose the keys.', '3 min', 'lavender', 'repeat', [
      'tip everything out',
      'trash the wrappers',
      'put keys and wallet in one place',
      'pack only what you need',
    ], ['irl']),
    t('laundry-step', 'irl', 'move the laundry along one step', 'wet clothes become a monster at 48 hours.', '5 min', 'paper', 'repeat', [
      'pick the pile',
      'wash, dry, or fold — just one step',
      'put it away',
    ], ['irl']),
    t('one-fruit', 'irl', 'buy one fruit or vegetable you actually like', 'your body is not an afterthought.', '10 min', 'coral', 'cup', [
      'pick one you will eat',
      'go get it',
      'put it where you can see it',
    ], ['irl']),
  ],
}

/** Universal chaos quests that rotate in every day, whatever domains were picked. */
export const CHAOS_TEMPLATES: readonly QuestTemplate[] = [
  t('finish-the-thing', 'irl', "finish the thing you've been avoiding", 'you know what it is.', '25 min', 'paper', 'ghost', [
    'name the thing out loud',
    'set a 25-minute timer',
    'do the ugliest possible version',
    'stop when the timer stops',
  ], ['chaos']),
  t('screenshots', 'irl', 'delete 47 unneeded screenshots', 'your gallery is a crime scene.', '5 min', 'paper', 'spark', [
    'open the gallery',
    'delete anything you cannot remember saving',
    'stop at 47 or when your thumb hurts',
  ], ['chaos']),
  t('reels-recess', 'irl', '20-minute recess for reels. then stop.', 'reels are a snack, not a lifestyle.', '20 min', 'lavender', 'phone', [
    'set a 20-minute timer',
    'scroll guilt-free',
    'close the app when it rings',
    'go do one real thing',
  ], ['chaos']),
  t('inbox-20', 'irl', 'clear 20 emails from the graveyard', 'archive counts as clearing.', '10 min', 'coral', 'mail', [
    'open your inbox',
    'archive or delete 20',
    'answer the one that matters',
    'close the tab',
  ], ['chaos']),
  t('tabs-10', 'irl', 'close 10 browser tabs you are not using', 'you will not read them. be honest.', '2 min', 'paper', 'repeat', [
    'open the tab bar',
    'close the oldest 10',
    'keep one that matters',
  ], ['chaos']),
  t('downloads', 'irl', 'open the thing in your downloads folder', 'downloads is where files go to be forgotten.', '5 min', 'lavender', 'broom', [
    'open downloads',
    'find the file you needed',
    'open it once',
    'delete the junk around it',
  ], ['chaos']),
]

export function templateById(id: string): QuestTemplate | undefined {
  for (const pool of Object.values(DAY_TEMPLATES)) {
    const found = pool.find((template) => template.id === id)
    if (found) return found
  }
  return CHAOS_TEMPLATES.find((template) => template.id === id)
}

export const STATUS_OPTIONS = [
  'trying',
  'locked in',
  'cooking',
  'cooked',
  'grinding',
  'healing',
  'chilling',
] as const
