import 'server-only'

import type { AdEventPayload } from './types'

/**
 * Ad event sink.
 *
 * SideQuest does not ship a database-backed ads analytics store. Events are
 * validated here and handed to a single function, which by default discards
 * them. To persist events, replace the body of recordAdEvents with an insert
 * into your own analytics store (server-side only) or forward them to the ad
 * provider's verified reporting endpoint. Never store user content here.
 *
 * Set ADS_EVENT_LOG=1 to print accepted events to the server log while
 * verifying an integration. No metrics, earnings, CPM or fill rates are ever
 * derived or displayed without verified provider reporting.
 */
export interface AdEventSink {
  record(events: AdEventPayload[]): Promise<void> | void
}

const noopSink: AdEventSink = {
  record() {
    // Intentionally empty: no analytics store is configured.
  },
}

function getSink(): AdEventSink {
  if (process.env.ADS_EVENT_LOG === '1') {
    return {
      record(events) {
        console.info('[ads:event]', JSON.stringify(events))
      },
    }
  }
  return noopSink
}

export async function recordAdEvents(events: AdEventPayload[]): Promise<void> {
  if (events.length === 0) return
  await getSink().record(events)
}

export function isAdEventSinkConfigured(): boolean {
  return process.env.ADS_EVENT_LOG === '1'
}
