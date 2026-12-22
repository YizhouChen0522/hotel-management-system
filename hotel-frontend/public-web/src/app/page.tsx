import { Footer } from '@/components/layout/Footer';
import { Header } from '@/components/layout/Header';
import { SectionRenderer } from '@/components/sections/SectionRenderer';
import { AuthGate } from '@/components/auth/AuthGate';
import { getHomePageData } from '@/features/cms/public-cms';
import { serverLocale } from '@/i18n/server-locale';
import { messages } from '@/i18n/messages';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const locale = await serverLocale();
  const t = messages[locale];
  // Staff-authored CMS content has its own locale and is not translated by the UI switch.
  const { page, navigation, location, promotions, scenes, unavailable } = await getHomePageData('zh-CN');

  return <>
    <Header navigation={navigation} hotelName={location?.hotelName} />
    <main>
      {page ? (
        <div className="home-sections">
          {page.sections.map(section =>
            <SectionRenderer key={section.key} section={section} promotions={promotions} location={location} scenes={scenes} />
          )}
        </div>
      ) : (
        <section className="empty-home">
          <p className="eyebrow">{t['home.welcome']}</p>
          <h1>{location?.hotelName || 'Hotel Retreat'}</h1>
          <p>{unavailable ? t['home.contentUnavailable'] : t['home.unpublished']}</p>
        </section>
      )}
      <section className="booking-band">
        <p className="eyebrow">{t['home.stayAwaits']}</p>
        <h2>{t['home.ctaHeading']}</h2>
        <AuthGate label={t['home.cta']} target="/booking" />
      </section>
    </main>
    <Footer location={location} />
  </>;
}
