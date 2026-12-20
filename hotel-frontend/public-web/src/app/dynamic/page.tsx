import Link from "next/link";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { getDynamicPages, getPublicLocation, getPublicNavigation } from "@/features/cms/public-cms";

export const dynamic = "force-dynamic";

export default async function DynamicIndex() {
  const [pages, navigation, location] = await Promise.all([
    getDynamicPages("zh-CN"), getPublicNavigation("zh-CN"), getPublicLocation("zh-CN"),
  ]);
  return <>
    <Header navigation={navigation} hotelName={location?.hotelName} />
    <main className="dynamic-index">
      <p className="eyebrow">NEWS & STORIES</p>
      <h1>酒店动态</h1>
      {pages.length ? <div className="dynamic-card-grid">
        {pages.map((page) => <Link className="dynamic-card" href={`/dynamic/${encodeURIComponent(page.slug)}`} key={page.slug}>
          <h2>{page.title}</h2>
          <p>查看内容 →</p>
        </Link>)}
      </div> : <p>目前还没有发布的动态。</p>}
    </main>
    <Footer location={location} />
  </>;
}
