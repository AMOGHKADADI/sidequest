import { connection } from 'next/server'

import { AdManager } from '@/components/ads/ad-manager'
import { SideQuestApp } from '@/components/sidequest/sidequest-app'
import { getAdsServerContext } from '@/lib/ads/config.server'
import { SideQuestProvider } from '@/lib/sidequest/store'

export default async function Page() {
  // Ads are resolved per request so env configuration takes effect without a rebuild.
  await connection()
  const { config, campaigns } = getAdsServerContext()

  return (
    <AdManager config={config} campaigns={campaigns}>
      <SideQuestProvider>
        <SideQuestApp />
      </SideQuestProvider>
    </AdManager>
  )
}
