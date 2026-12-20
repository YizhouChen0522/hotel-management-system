import { notFound } from "next/navigation";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { DynamicBlocks } from "@/components/cms/DynamicBlocks";
import { SectionRenderer } from "@/components/sections/SectionRenderer";
import { ApiRequestError } from "@/lib/api/server-fetch";
import {
  getDynamicPage, getPublicLocation, getPublicNavigation,
  getPublicPage, getPublicPromotions, getPublicScenes,
} from "@/features/cms/public-cms";

export const dynamic = "force-dynamic";

export default async function DynamicDetail({ params }: PageProps<"/dynamic/[slug]">) {
  const { slug } = await params;
  const locale = "zh-CN";
  const [navigation, location] = await Promise.all([
    getPublicNavigation(locale), getPublicLocation(locale),
  ]);
  const dynamicPage = await getDynamicPage(slug, locale).catch((error: unknown) => {
    if (error instanceof ApiRequestError && error.status === 404) return null;
    throw error;
  });
  if (dynamicPage) {
    return <>
      <Header navigation={navigation} hotelName={location?.hotelName} />
      <main className={`dynamic-page theme-${dynamicPage.themeKey.toLowerCase()}`}>
        <h1>{dynamicPage.title}</h1>
        <DynamicBlocks blocks={dynamicPage.blocks} />
      </main>
      <Footer location={location} />
    </>;
  }
  const legacy = await Promise.all([
      getPublicPage(slug, locale), getPublicPromotions(locale), getPublicScenes(locale),
    ]).catch((error: unknown) => {
      if (error instanceof ApiRequestError && error.status === 404) return null;
      throw error;
    });
  if (!legacy) notFound();
  const [page, promotions, scenes] = legacy;
  return <>
      <Header navigation={navigation} hotelName={location?.hotelName} />
      <main className="content-page">
        <header className="page-title"><h1>{page.title}</h1></header>
        {page.sections.map((section) => <SectionRenderer key={section.key} section={section}
          promotions={promotions} location={location} scenes={scenes} />)}
      </main>
      <Footer location={location} />
    </>;
}
