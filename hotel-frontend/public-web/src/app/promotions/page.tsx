import { Footer } from '@/components/layout/Footer'
import { Header } from '@/components/layout/Header'
import { SectionRenderer } from '@/components/sections/SectionRenderer'
import { getPublicLocation, getPublicNavigation, getPublicPromotions } from '@/features/cms/public-cms'
import { serverLocale } from '@/i18n/server-locale'
import { messages } from '@/i18n/messages'

export const dynamic = 'force-dynamic'

export default async function PromotionsPage() {
  const t = messages[await serverLocale()]
  const [navigationResult, locationResult, promotionResult] = await Promise.allSettled([
    getPublicNavigation('zh-CN'),
    getPublicLocation('zh-CN'),
    getPublicPromotions('zh-CN'),
  ])
  const navigation = navigationResult.status === 'fulfilled' ? navigationResult.value : []
  const location = locationResult.status === 'fulfilled' ? locationResult.value : null
  const promotions = promotionResult.status === 'fulfilled' ? promotionResult.value : []

  return (
    <>
      <Header navigation={navigation} hotelName={location?.hotelName} />
      <main className="content-page">
        <header className="page-title">
          <p className="eyebrow">{t['promotions.eyebrow']}</p>
          <h1>{t['promotions.heading']}</h1>
        </header>
        <SectionRenderer
          section={{ key: 'all-promotions', type: 'PROMOTION_LIST', sortOrder: 0, payload: JSON.stringify({ title: t['promotions.heading'] }) }}
          promotions={promotions}
        />
      </main>
      <Footer location={location} />
    </>
  )
}
