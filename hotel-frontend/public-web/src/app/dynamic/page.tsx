import Link from "next/link";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { getDynamicPages, getPublicLocation, getPublicNavigation } from "@/features/cms/public-cms";
import { serverLocale } from "@/i18n/server-locale";
import { messages } from "@/i18n/messages";

export const dynamic = "force-dynamic";

export default async function DynamicIndex() {
  const t = messages[await serverLocale()];
  const [pages, navigation, location] = await Promise.all([
    getDynamicPages("zh-CN"), getPublicNavigation("zh-CN"), getPublicLocation("zh-CN"),
  ]);
  return <>
    <Header navigation={navigation} hotelName={location?.hotelName} />
    <main className="dynamic-index">
      <p className="eyebrow">{t['dynamic.eyebrow']}</p>
      <h1>{t['dynamic.heading']}</h1>
      {pages.length ? <div className="dynamic-card-grid">
        {pages.map((page) => <Link className="dynamic-card" href={`/dynamic/${encodeURIComponent(page.slug)}`} key={page.slug}>
          <h2>{page.title}</h2>
          <p>{t['dynamic.view']}</p>
        </Link>)}
      </div> : <p>{t['dynamic.empty']}</p>}
    </main>
    <Footer location={location} />
  </>;
}
