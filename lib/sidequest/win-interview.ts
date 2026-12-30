import { DOMAIN_IDS, DOMAIN_MAP, type DomainId } from './library'

/* ------------------------------------------------------------------ */
/* Cross-AI interview prompt                                           */
/* ------------------------------------------------------------------ */

/** Matches the Q3 textarea's maxLength in onboarding. */
export const WIN_MAX_LENGTH = 160
export const WIN_QUESTION = 'What does winning look like for you?'

export type WinAiProviderId = 'chatgpt' | 'gemini' | 'claude' | 'any'

export interface WinAiProvider {
  id: WinAiProviderId
  label: string
  /** Official destination for a new chat, or null when there is no single one. */
  url: string | null
  /** Where the prompt should be pasted, phrased for confirmation copy. */
  destination: string
  /** Added to the prompt so the AI stays inside this conversation. */
  groundRule: string
}

export const WIN_AI_PROVIDERS: readonly WinAiProvider[] = [
  {
    id: 'chatgpt',
    label: 'ChatGPT',
    url: 'https://chatgpt.com/',
    destination: 'a new chat on chatgpt.com',
    groundRule:
      'Do not use ChatGPT memory, custom instructions, web browsing, connectors or tools for this — work only from this conversation.',
  },
  {
    id: 'gemini',
    label: 'Google Gemini',
    url: 'https://gemini.google.com/app',
    destination: 'a new chat on gemini.google.com',
    groundRule:
      'Do not use Google Search, personal context or other Gemini apps for this — work only from this conversation.',
  },
  {
    id: 'claude',
    label: 'Claude',
    url: 'https://claude.ai/new',
    destination: 'a new chat on claude.ai',
    groundRule:
      'Do not use Claude memory, projects, connectors or tools for this — work only from this conversation.',
  },
  {
    id: 'any',
    label: 'Any AI',
    url: null,
    destination: 'a new chat in your preferred AI assistant',
    groundRule:
      'Do not rely on saved memory, browsing, tools, integrations or any assistant-specific features for this — work only from this conversation.',
  },
]

const PROVIDER_MAP = Object.fromEntries(WIN_AI_PROVIDERS.map((provider) => [provider.id, provider])) as Record<
  WinAiProviderId,
  WinAiProvider
>

export function winAiProvider(id: WinAiProviderId): WinAiProvider {
  return PROVIDER_MAP[id]
}

export interface WinPromptInput {
  provider: WinAiProviderId
  /** Domains the user already picked in onboarding. Used as context only. */
  domains: DomainId[]
  /** Whatever is currently in the answer box. Included as a starting point, never sent by SIDEQUEST. */
  draft?: string
}

/**
 * Builds a self-contained interview prompt for an external AI. Pure and local:
 * nothing here calls a provider, and the prompt never depends on provider
 * features (memory, browsing, tools) — it explicitly turns them off.
 */
export function buildWinInterviewPrompt(input: WinPromptInput): string {
  const provider = winAiProvider(input.provider)
  const domainLabels = input.domains
    .map((id) => DOMAIN_MAP[id]?.label)
    .filter((label): label is string => Boolean(label))
  const draft = cleanText(input.draft ?? '').slice(0, WIN_MAX_LENGTH)

  const contextLine =
    domainLabels.length > 0
      ? `- Areas I already said 2027 is about: ${domainLabels.join(', ')}.`
      : '- Areas I already said 2027 is about: I have not picked any yet.'
  const draftLine = draft
    ? `- What I have typed in the answer box so far: "${draft}"`
    : '- What I have typed in the answer box so far: nothing yet.'

  return [
    'You are interviewing me briefly so I can answer one onboarding question in my own words. Follow these instructions exactly.',
    '',
    'THE QUESTION I NEED TO ANSWER',
    `"${WIN_QUESTION}"`,
    '',
    'WHY SIDEQUEST ASKS IT',
    'SIDEQUEST is a personal planning app. This question is step 3 of 5 in its onboarding, which builds my plan for the year 2027. My answer gets pinned, word for word, to the top of my 2027 checklist and is used to shape my goals and daily quests. I need one honest, specific-enough sentence about what a winning 2027 would actually look like for me — not a vision board, and not a full year plan.',
    '',
    'CONTEXT I ALREADY GAVE SIDEQUEST',
    contextLine,
    draftLine,
    '',
    'HOW TO INTERVIEW ME',
    '- Ask 3 to 5 short questions in total, one at a time. Wait for my reply before asking the next question.',
    '- Choose each next question based on what I just said. Skip anything I already answered and never ask every question from a fixed script.',
    '- Only explore what helps you understand what winning means to me: what I actually want, why it matters to me, what a successful year would look like in real life, which one or two outcomes matter most, and any practical constraints that are relevant. Stop as soon as you have enough for a clear answer.',
    '- Mix open questions with optional suggestions: where it helps, offer 2 to 3 short example answers I can pick from — and always say I can answer in my own words or skip.',
    '- If I reply freely, skip a question, say "I don\'t know", or give a vague answer, accept it and move on. One gentle rephrasing is fine; never pressure me.',
    '- Keep it short and human. No motivational clichés, no personality or clinical claims, no generic productivity advice, no leading questions, and no asking the same question twice in different words.',
    '',
    'WHAT NOT TO DO',
    '- Do not assume personal facts about my life (age, school, job, money, health, relationships). Ask if something matters.',
    '- Do not invent ambitions for me or put words in my mouth.',
    '- Do not define success with generic clichés ("grind", "hustle", "best version of yourself", fame, wealth). Use only what I tell you.',
    '- Clearly separate my words from your ideas. Anything you suggest is optional: label it as a suggestion, ask whether it is actually true for me, and leave it out unless I confirm it.',
    '- Do not ask for passwords, bank or card details, ID numbers, private journals, health records or anything else sensitive. None of that is needed for this question.',
    `- ${provider.groundRule}`,
    '',
    'AFTER THE INTERVIEW',
    '- Reply with ONLY my final answer — no preamble, no explanation, no quotation marks, no headings, no follow-up question.',
    '- Write it in the first person, in my own language and meaning, the way I would say it out loud.',
    '- One or two short sentences, no more than 160 characters if possible, ready to paste into a single text field.',
    '- If I skipped or said very little, write the simplest sentence that honestly matches what I said. Do not fill gaps with invented numbers, dates, targets or circumstances.',
    '',
    'Start now by asking your first question.',
  ].join('\n')
}

/* ------------------------------------------------------------------ */
/* Deterministic answer analysis                                       */
/* ------------------------------------------------------------------ */

export type WinAmbiguity = 'empty' | 'vague' | 'somewhat-clear' | 'clear'

export interface WinAnswerAnalysis {
  /** The user's exact words (trimmed), preserved separately from any interpretation. */
  original: string
  /** Short internal reading of the goal, derived only from what the user wrote. */
  normalizedGoal: string
  /** Goal domains detected in the answer. */
  domains: DomainId[]
  /** Distinct outcomes the user stated, split from their own clauses. */
  outcomes: string[]
  /** Explicit constraints the user stated. Never inferred. */
  constraints: string[]
  /** Numbers, amounts or cadences the user actually wrote. Never invented. */
  measurableIndicators: string[]
  /** Gaps that would help later planning, phrased as prompts to the user. */
  missingInformation: string[]
  ambiguity: WinAmbiguity
  /** 0–1: how specific the answer is as written. */
  confidence: number
  /** Non-blocking clarification question when the answer is too vague. */
  clarification: string | null
}

/** The subset that downstream planning consumes. Never includes or replaces `original`. */
export type WinInterpretation = Pick<
  WinAnswerAnalysis,
  'normalizedGoal' | 'domains' | 'outcomes' | 'constraints' | 'measurableIndicators' | 'missingInformation' | 'ambiguity'
>

const VAGUE_CLARIFICATION = 'What would success look like in practice?'
const DONT_KNOW_CLARIFICATION = 'No pressure. If 2027 went well, what would be different?'

const FILLER_WORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'nor', 'so', 'then', 'than', 'that', 'this', 'these', 'those', 'there', 'here',
  'i', 'me', 'my', 'mine', 'myself', 'we', 'us', 'our', 'you', 'your', 'it', 'its', 'they', 'them', 'their',
  'am', 'is', 'are', 'was', 'were', 'be', 'been', 'being', 'do', 'does', 'did', 'have', 'has', 'had',
  'will', 'would', 'can', 'could', 'should', 'may', 'might', 'must', 'shall', 'going', 'gonna', 'wanna', 'gotta',
  'want', 'wants', 'wanted', 'like', 'hope', 'hoping', 'plan', 'planning', 'plans', 'goal', 'goals', 'dream', 'dreams',
  'aim', 'aiming', 'try', 'trying', 'need', 'needs', 'wish', 'wishing', 'get', 'getting', 'got', 'make', 'making',
  'become', 'becoming', 'feel', 'feeling', 'keep', 'keeping', 'really', 'very', 'just', 'also', 'too', 'only', 'even',
  'some', 'something', 'anything', 'everything', 'thing', 'things', 'stuff', 'more', 'most', 'much', 'many', 'lot', 'lots',
  'all', 'any', 'for', 'from', 'into', 'onto', 'over', 'under', 'with', 'about', 'after', 'around', 'through', 'out', 'off',
  'up', 'down', 'back', 'again', 'once', 'when', 'where', 'which', 'while', 'who', 'whom', 'what', 'why', 'how',
  'if', 'not', 'no', 'yes', 'ok', 'okay', 'maybe', 'please', 'truly', 'honestly', 'finally', 'at', 'in', 'on', 'of', 'to',
  'as', 'by', 'per', 'year', 'years', '2026', '2027', '2028', 'myself', 'right', 'now',
])

const GENERIC_PATTERNS: readonly RegExp[] = [
  /\b(?:be|become|get|feel)\s+(?:more\s+|really\s+|super\s+|very\s+)?(?:successful|success|happy|happier|great|better|rich|famous|popular|productive|motivated|focused|consistent|disciplined|healthy|fit|strong)\b/gi,
  /\b(?:do|get|be)\s+better\b/gi,
  /\b(?:improve|fix|change)\s+(?:myself|my life|everything)\b/gi,
  /\bget\s+my\s+life\s+together\b/gi,
  /\b(?:the\s+)?best\s+version\s+of\s+(?:myself|me)\b/gi,
  /\bachieve\s+(?:my\s+)?(?:goals|dreams|full\s+potential|potential)\b/gi,
  /\bfigure\s+(?:it|things|my\s+life)\s+out\b/gi,
  /\b(?:success|successful|successfully)\b/gi,
  /\b(?:grind|grinding|hustle|hustling)\b/gi,
  /\bmake\s+(?:it|bank|money)\b/gi,
  /\b(?:have|had)\s+a\s+good\s+year\b/gi,
  /\beverything\s+(?:goes\s+|go|to\s+go\s+)?(?:right|well)\b/gi,
]

const DOMAIN_KEYWORDS: Record<DomainId, RegExp> = {
  study:
    /\b(?:study|studying|college|university|school|exam|exams|sat|act|jee|neet|boards?|grade|grades|gpa|class|classes|degree|admission|admissions|scholarship|semester|homework|iit|nit|iiit|mit|ivy|olympiad|hackathon|coding|code|programming|python|javascript|dsa|web\s?dev)\b/i,
  money: /(?:₹|\brupees?\b|\bsav(?:e|ing|ings)\b|\binvest(?:ing|ment)?\b|\bmoney\b|\bdebt\b|\bincome\b|\bsalary\b|\bafford\b|\bbudget\b|\bfinancial(?:ly)?\b|\bemergency\s+fund\b)/i,
  body: /\b(?:fit|fitness|gym|workout|workouts|exercise|run|running|weight|muscle|sleep|sleeping|slept|tired|healthy|health|diet|eat|eating|abs|stamina|steps|marathon|yoga)\b/i,
  creative: /\b(?:draw|drawing|sketch|paint|painting|art|artist|design|music|guitar|piano|sing|singing|write|writing|book|novel|film|video|content|youtube|instagram|podcast|creative|portfolio)\b/i,
  friends: /\b(?:friends?|friendship|social|socialize|people|community|club|party|date|dating|relationship|family|squad|hangout)\b/i,
  gaming: /\b(?:game|games|gaming|valorant|bgmi|minecraft|fortnite|chess|rank|ranked|elo|esports?|stream|twitch|console|steam)\b/i,
  career: /\b(?:job|internship|intern|career|resume|cv|interview|freelance|client|business|startup|side\s?hustle|hire|hired|promotion|network|linkedin|work)\b/i,
  irl: /\b(?:room|clean|tidy|organi[sz]ed?|routine|habit|habits|phone|screen\s?time|scroll|reels|morning|outside|nature|home|cook|cooking)\b/i,
}

const CONSTRAINT_PATTERN =
  /\b(?:without|cannot|can'?t|no more than|at most|only have|only got|despite|even though|instead of|except|other than|stuck with|limited to|working full[- ]?time|after work|after school|on a budget|too broke|no money|no wifi|don'?t have|do not have)\b/i

const MEASURABLE_PATTERNS: readonly RegExp[] = [
  /(?:₹|rs\.?|\$|€|£)\s?\d[\d,]*(?:\.\d+)?/gi,
  /\b\d{1,3}(?:,\d{3})+\b/g,
  /\b\d+(?:\.\d+)?\s?(?:%|percent|kg|kgs?|lbs?|hours?|hrs?|minutes?|mins?|times|days?|weeks?|months?|pages?|chapters?|books?|lakhs?|crores?|k)\b/gi,
  /\b\d+(?:\.\d+)?\s?x\s?(?:a|per|every)\s?(?:week|day|month)\b/gi,
  /\b\d+\s?(?:a|per|every)\s?(?:week|day|month)\b/gi,
  /\b(?:rank|top|place|position|gpa|score|percentile)\s*#?\s*\d+(?:\.\d+)?\b/gi,
  /\b\d+(?:\.\d+)?\s?(?:sat|act|ielts|toefl|gpa|score|km|miles?)\b/gi,
]

const DONT_KNOW_PATTERN = /^(?:i\s+)?(?:don'?t\s+know|do\s+not\s+know|dunno|idk|no\s+idea|not\s+sure|nothing(?:\s+yet)?)\b/i

function cleanText(value: string): string {
  return value.replace(/\s+/g, ' ').trim()
}

function truncate(value: string, max: number): string {
  if (value.length <= max) return value
  const cut = value.slice(0, max)
  const lastSpace = cut.lastIndexOf(' ')
  return `${(lastSpace > Math.floor(max * 0.6) ? cut.slice(0, lastSpace) : cut).trim()}…`
}

function substantiveTokens(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/i)
    .filter((token) => token.length >= 3 && !FILLER_WORDS.has(token))
}

function stripLeadFiller(input: string): string {
  const patterns: readonly RegExp[] = [
    /^(?:for\s+me,?\s*)/i,
    /^(?:in\s+2027,?\s*)/i,
    /^(?:i\s+(?:really\s+|just\s+|honestly\s+|simply\s+|also\s+)?(?:want|wanna|would\s+like|'d\s+like|hope|plan|need|wish|aim|try)\s+(?:to\s+)?)/i,
    /^(?:i(?:'m|'d)\s+(?:trying|hoping|planning|aiming)\s+to\s+)/i,
    /^(?:my\s+(?:goal|plan|dream|aim|win|vision)(?:\s+for\s+2027)?\s+(?:is|would\s+be)\s+(?:to\s+)?)/i,
    /^(?:to\s+)/i,
    /^(?:that\s+)/i,
  ]
  let text = cleanText(input).replace(/[.!?;]+$/, '')
  let changed = true
  while (changed) {
    changed = false
    for (const pattern of patterns) {
      const next = text.replace(pattern, '').trim()
      if (next !== text) {
        text = next
        changed = true
      }
    }
  }
  return text.replace(/^[A-Z](?=[a-z])/, (char) => char.toLowerCase())
}

function splitClauses(clean: string): string[] {
  return clean
    .split(/\s*(?:[,;]|&|\+|\band\b|\bthen\b|\bbut\b)\s*/i)
    .map((part) => part.trim())
    .filter((part) => part.length >= 3 && substantiveTokens(part).length > 0)
}

function detectDomains(text: string): DomainId[] {
  return DOMAIN_IDS.filter((id) => DOMAIN_KEYWORDS[id].test(text))
}

function detectMeasurable(text: string): string[] {
  const found: string[] = []
  for (const pattern of MEASURABLE_PATTERNS) {
    pattern.lastIndex = 0
    for (const match of text.matchAll(pattern)) {
      const value = cleanText(match[0])
      const lower = value.toLowerCase()
      if (value && !found.some((item) => item.toLowerCase().includes(lower))) found.push(value)
      if (found.length >= 6) return found
    }
  }
  return found
}

function detectConstraints(clean: string): string[] {
  return splitClauses(clean)
    .filter((clause) => CONSTRAINT_PATTERN.test(clause))
    .map((clause) => truncate(clause, 100))
    .slice(0, 4)
}

/**
 * Reads the Q3 answer with transparent, deterministic rules. It never adds
 * facts the user did not write: vague input stays vague and gets a single
 * non-blocking clarification instead of invented specifics.
 */
export function analyzeWinAnswer(raw: string): WinAnswerAnalysis {
  const original = raw.trim()
  const clean = cleanText(original)

  if (!clean) {
    return {
      original,
      normalizedGoal: '',
      domains: [],
      outcomes: [],
      constraints: [],
      measurableIndicators: [],
      missingInformation: [],
      ambiguity: 'empty',
      confidence: 0,
      clarification: null,
    }
  }

  const domains = detectDomains(clean)
  const measurableIndicators = detectMeasurable(clean)
  const constraints = detectConstraints(clean)
  const outcomes = splitClauses(clean)
    .map((clause) => truncate(stripLeadFiller(clause), 90))
    .filter((clause) => substantiveTokens(clause).length > 0)
    .slice(0, 6)

  const rawTokens = substantiveTokens(clean)
  let residue = clean
  let genericMatched = false
  for (const pattern of GENERIC_PATTERNS) {
    pattern.lastIndex = 0
    if (pattern.test(residue)) {
      genericMatched = true
      pattern.lastIndex = 0
      residue = residue.replace(pattern, ' ')
    }
  }
  const residueTokens = substantiveTokens(residue)

  const soundsLost = DONT_KNOW_PATTERN.test(clean) && rawTokens.length <= 4
  const hasConcreteSignal = measurableIndicators.length > 0 || domains.length > 0

  let ambiguity: WinAmbiguity
  if (soundsLost) {
    ambiguity = 'vague'
  } else if (rawTokens.length === 0) {
    ambiguity = 'vague'
  } else if (
    !hasConcreteSignal &&
    residueTokens.length <= 1 &&
    (genericMatched || rawTokens.length <= 2)
  ) {
    ambiguity = 'vague'
  } else if (hasConcreteSignal) {
    ambiguity = genericMatched && residueTokens.length === 0 ? 'somewhat-clear' : 'clear'
  } else if (genericMatched && residueTokens.length <= 2) {
    ambiguity = 'somewhat-clear'
  } else if (rawTokens.length <= 2) {
    ambiguity = 'somewhat-clear'
  } else {
    ambiguity = 'clear'
  }

  const missingInformation: string[] = []
  if (ambiguity === 'vague') missingInformation.push('what success looks like in practice')
  if (/\b(?:rank|ranked|elo)\b/i.test(clean) && !/\b(?:rank|top|place|position|elo)\s*#?\s*\d+/i.test(clean)) {
    missingInformation.push('which rank or how far')
  }
  if (/\b(?:save|saving|savings|invest|investing|debt|money)\b/i.test(clean) && measurableIndicators.length === 0) {
    missingInformation.push('how much')
  }
  if (
    /\b(?:fit|fitness|gym|weight|run|running|muscle)\b/i.test(clean) &&
    measurableIndicators.length === 0 &&
    ambiguity !== 'vague'
  ) {
    missingInformation.push('what would show it is working — a number, a habit or a milestone')
  }
  if (
    /\b(?:college|university|admission|exam|sat|jee|neet|board)\b/i.test(clean) &&
    measurableIndicators.length === 0 &&
    !/\b(?:dream|specific|top|best)\b/i.test(clean)
  ) {
    missingInformation.push('which college, exam or score counts as a win')
  }

  const normalizedGoal = truncate(stripLeadFiller(clean), 120)

  const confidenceByAmbiguity: Record<WinAmbiguity, number> = {
    empty: 0,
    vague: 0.25,
    'somewhat-clear': 0.6,
    clear: 0.85,
  }
  const confidence =
    ambiguity === 'clear'
      ? Math.min(0.98, confidenceByAmbiguity[ambiguity] + Math.min(0.1, measurableIndicators.length * 0.03))
      : confidenceByAmbiguity[ambiguity]

  const clarification =
    ambiguity === 'vague' ? (soundsLost ? DONT_KNOW_CLARIFICATION : VAGUE_CLARIFICATION) : null

  return {
    original,
    normalizedGoal,
    domains,
    outcomes,
    constraints,
    measurableIndicators,
    missingInformation: missingInformation.slice(0, 3),
    ambiguity,
    confidence: Math.round(confidence * 100) / 100,
    clarification,
  }
}

/** The planning-facing slice of an analysis. Keeps `original` out of normalized fields. */
export function interpretationOf(analysis: WinAnswerAnalysis): WinInterpretation {
  return {
    normalizedGoal: analysis.normalizedGoal,
    domains: [...analysis.domains],
    outcomes: [...analysis.outcomes],
    constraints: [...analysis.constraints],
    measurableIndicators: [...analysis.measurableIndicators],
    missingInformation: [...analysis.missingInformation],
    ambiguity: analysis.ambiguity,
  }
}

const AMBIGUITY_VALUES: readonly WinAmbiguity[] = ['empty', 'vague', 'somewhat-clear', 'clear']

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string')
}

/** Runtime guard for analyses loaded from storage. */
export function isWinAnswerAnalysis(value: unknown): value is WinAnswerAnalysis {
  if (!value || typeof value !== 'object') return false
  const candidate = value as Record<string, unknown>
  return (
    typeof candidate.original === 'string' &&
    typeof candidate.normalizedGoal === 'string' &&
    typeof candidate.confidence === 'number' &&
    (candidate.clarification === null || typeof candidate.clarification === 'string') &&
    typeof candidate.ambiguity === 'string' &&
    (AMBIGUITY_VALUES as readonly string[]).includes(candidate.ambiguity) &&
    isStringArray(candidate.outcomes) &&
    isStringArray(candidate.constraints) &&
    isStringArray(candidate.measurableIndicators) &&
    isStringArray(candidate.missingInformation) &&
    Array.isArray(candidate.domains) &&
    candidate.domains.every((domain) => (DOMAIN_IDS as readonly string[]).includes(domain as string))
  )
}
