import { DOMAIN_MAP, type DomainId } from './library'
import type { OnboardingAnswers } from './plan'

/**
 * Versioned, explainable archetypes. Everything here is deterministic and derived only from what the
 * person explicitly chose in onboarding (domains, time budget, "currently" pill, and the structured
 * reading of their own win answer). No sensitive traits are inferred, and the result stays private.
 */
export const ARCHETYPE_TAXONOMY_VERSION = 1

export interface ArchetypeDefinition {
  key: string
  name: string
  tagline: string
  /** Domain affinities (0–3) used by the weighted rules below. */
  domains: Partial<Record<DomainId, number>>
}

export const ARCHETYPES: readonly ArchetypeDefinition[] = [
  {
    key: 'builder',
    name: 'The Builder',
    tagline: 'you like outcomes you can point at.',
    domains: { career: 3, money: 3, study: 1 },
  },
  {
    key: 'explorer',
    name: 'The Explorer',
    tagline: 'new places, new people, new attempts.',
    domains: { irl: 3, gaming: 2, friends: 1 },
  },
  {
    key: 'comeback',
    name: 'The Comeback Arc',
    tagline: 'this year is a reset, on your terms.',
    domains: { body: 3, study: 2, career: 1 },
  },
  {
    key: 'skill_collector',
    name: 'The Skill Collector',
    tagline: 'you collect abilities, not trophies.',
    domains: { study: 3, creative: 2, career: 1 },
  },
  {
    key: 'connector',
    name: 'The Connector',
    tagline: 'your wins usually have other people in them.',
    domains: { friends: 3, irl: 2 },
  },
  {
    key: 'quiet_climber',
    name: 'The Quiet Climber',
    tagline: 'small, steady steps that add up quietly.',
    domains: { study: 2, body: 2, money: 2 },
  },
  {
    key: 'creative_chaos',
    name: 'The Creative Chaos',
    tagline: 'messy ideas, real things made out of them.',
    domains: { creative: 3, gaming: 2, irl: 1 },
  },
  {
    key: 'life_architect',
    name: 'The Life Architect',
    tagline: 'you are redesigning the whole board, not one square.',
    domains: { study: 1, money: 1, body: 1, creative: 1, friends: 1, career: 1, irl: 1 },
  },
] as const

export interface ArchetypeResult {
  key: string
  name: string
  tagline: string
  /** Plain-language reason for this result, built only from the user's own answers. */
  explanation: string
  taxonomyVersion: number
}

const SHIP_WORDS = /\b(ship|build|launch|start|make|prototype|portfolio|business|freelance|client)\b/i
const RETURN_WORDS = /\b(again|back|restart|reset|comeback|return|rebuild|recover|healthier|fitter)\b/i
const PEOPLE_WORDS = /\b(friends|family|community|team|people|together|relationship|relationships|network)\b/i

function scoreFor(definition: ArchetypeDefinition, answers: OnboardingAnswers): number {
  const chosen = answers.domains.length > 0 ? answers.domains : (['study'] as DomainId[])
  let score = 0

  for (const domain of chosen) {
    score += definition.domains[domain] ?? 0
  }

  // A broad set of chosen domains is itself a signal for the whole-life planner.
  if (definition.key === 'life_architect' && chosen.length >= 3) score += 3

  const win = answers.win ?? ''
  const analysis = answers.winAnalysis

  if (definition.key === 'builder' && SHIP_WORDS.test(win)) score += 2
  if (definition.key === 'comeback' && (RETURN_WORDS.test(win) || answers.status === 'healing')) score += 2
  if (definition.key === 'connector' && PEOPLE_WORDS.test(win)) score += 2
  if (
    (definition.key === 'skill_collector' || definition.key === 'builder') &&
    (analysis?.measurableIndicators.length ?? 0) > 0
  ) {
    score += 1
  }
  if (definition.key === 'quiet_climber' && (answers.timeBudget === '5' || answers.timeBudget === '15')) score += 1
  if (definition.key === 'life_architect' && (analysis?.outcomes.length ?? 0) >= 2) score += 1

  return score
}

function describeSignals(answers: OnboardingAnswers): string {
  const chosen = answers.domains.length > 0 ? answers.domains : (['study'] as DomainId[])
  const labels = chosen.map((domain) => DOMAIN_MAP[domain].label.toLowerCase())
  const labelText = labels.length === 1 ? labels[0] : `${labels.slice(0, -1).join(', ')} and ${labels[labels.length - 1]}`

  const parts: string[] = [`You picked ${labelText} for 2027`]
  const analysis = answers.winAnalysis
  if (analysis && analysis.outcomes.length > 0) {
    parts.push(`and wrote down ${analysis.outcomes.length === 1 ? 'one clear outcome' : `${analysis.outcomes.length} outcomes`} in your own words`)
  }
  if (analysis && analysis.measurableIndicators.length > 0) {
    parts.push('with real numbers attached')
  }
  if (answers.status && answers.status !== 'trying') {
    parts.push(`while feeling “${answers.status}”`)
  }
  return parts.join(', ')
}

export function computeArchetype(answers: OnboardingAnswers): ArchetypeResult {
  let best: ArchetypeDefinition = ARCHETYPES[0]!
  let bestScore = -1
  for (const definition of ARCHETYPES) {
    const score = scoreFor(definition, answers)
    // Strictly greater keeps the taxonomy order as a stable, documented tie-break.
    if (score > bestScore) {
      best = definition
      bestScore = score
    }
  }

  return {
    key: best.key,
    name: best.name,
    tagline: best.tagline,
    explanation: `${describeSignals(answers)}. That reads closest to ${best.name}: ${best.tagline}`,
    taxonomyVersion: ARCHETYPE_TAXONOMY_VERSION,
  }
}
