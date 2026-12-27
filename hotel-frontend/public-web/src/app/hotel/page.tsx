import Link from "next/link";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { DynamicBlocks } from "@/components/cms/DynamicBlocks";
import { SectionRenderer } from "@/components/sections/SectionRenderer";
import { ApiRequestError } from "@/lib/api/server-fetch";
import {
  getDynamicPage,
  getPublicLocation,
  getPublicPage,
  getPublicPromotions,
  getPublicScenes,
} from "@/features/cms/public-cms";
import { getTranslations } from "next-intl/server";

export const dynamic = "force-dynamic";

export default async function HotelDetailsPage() {
  const t = await getTranslations("common");
  const locale = "zh-CN";

  const [locationResult, dynamicResult, pageResult, promotionsResult, scenesResult] =
    await Promise.allSettled([
      getPublicLocation(locale),
      getDynamicPage("hotel", locale),
      getPublicPage("hotel", locale),
      getPublicPromotions(locale),
      getPublicScenes(locale),
    ]);

  const location = locationResult.status === "fulfilled" ? locationResult.value : null;
  const dynamicPage =
    dynamicResult.status === "fulfilled"
      ? dynamicResult.value
      : dynamicResult.reason instanceof ApiRequestError && dynamicResult.reason.status === 404
        ? null
        : null;
  const legacyPage =
    pageResult.status === "fulfilled"
      ? pageResult.value
      : pageResult.reason instanceof ApiRequestError && pageResult.reason.status === 404
        ? null
        : null;
  const promotions = promotionsResult.status === "fulfilled" ? promotionsResult.value : [];
  const scenes = scenesResult.status === "fulfilled" ? scenesResult.value : [];

  return (
    <>
      <Header hotelName={location?.hotelName} />
      {dynamicPage ? (
        <main className={`dynamic-page theme-${dynamicPage.themeKey.toLowerCase()}`}>
          <p className="eyebrow">
            <Link href="/">{t("nav.backHome")}</Link>
          </p>
          <h1>{dynamicPage.detailTitleLocale === "en" && dynamicPage.titleEn?.trim() ? dynamicPage.titleEn.trim() : dynamicPage.title}</h1>
          <DynamicBlocks blocks={dynamicPage.blocks} />
        </main>
      ) : legacyPage ? (
        <main className="content-page">
          <header className="page-title">
            <p className="eyebrow">
              <Link href="/">{t("nav.backHome")}</Link>
            </p>
            <p className="eyebrow">{t("hotel.eyebrow")}</p>
            <h1>{legacyPage.title}</h1>
          </header>
          {legacyPage.sections.map((section) => (
            <SectionRenderer
              key={section.key}
              section={section}
              promotions={promotions}
              location={location}
              scenes={scenes}
            />
          ))}
        </main>
      ) : (
        <main className="content-page">
          <header className="page-title">
            <p className="eyebrow">
              <Link href="/">{t("nav.backHome")}</Link>
            </p>
            <p className="eyebrow">{t("hotel.eyebrow")}</p>
            <h1>{location?.hotelName || t("hotel.heading")}</h1>
          </header>
          <section className="section-empty">
            <p>{t("hotel.empty")}</p>
          </section>
        </main>
      )}
      <Footer location={location} />
    </>
  );
}
