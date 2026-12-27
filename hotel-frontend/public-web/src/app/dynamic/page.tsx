import Link from "next/link";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { getDynamicPages, getPublicLocation, getPublicNavigation } from "@/features/cms/public-cms";
import { serverLocale } from "@/i18n/server-locale";
import { getTranslations } from "next-intl/server";

export const dynamic = "force-dynamic";

const RESERVED_SLUGS = new Set(["home", "hotel"]);

export default async function DynamicIndex() {
  const [t, uiLocale] = await Promise.all([getTranslations("common"), serverLocale()]);
  const [pagesResult, navigationResult, locationResult] = await Promise.allSettled([
    getDynamicPages("zh-CN"),
    getPublicNavigation("zh-CN"),
    getPublicLocation("zh-CN"),
  ]);
  const allPages = pagesResult.status === "fulfilled" ? pagesResult.value : [];
  const navigation = navigationResult.status === "fulfilled" ? navigationResult.value : [];
  const location = locationResult.status === "fulfilled" ? locationResult.value : null;

  const dynamicPages = allPages.filter((page) => !RESERVED_SLUGS.has(page.slug));
  const seenSlugs = new Set(dynamicPages.map((page) => page.slug));

  const extraNavItems = navigation.filter((item) => {
    if (item.targetType === "INTERNAL_PAGE") {
      const slug = item.targetValue?.trim();
      if (!slug || RESERVED_SLUGS.has(slug) || seenSlugs.has(slug)) return false;
      seenSlugs.add(slug);
      return true;
    }
    return item.targetType === "EXTERNAL_URL" && Boolean(item.targetValue?.trim());
  });

  return (
    <>
      <Header hotelName={location?.hotelName} />
      <main className="dynamic-index">
        <p className="eyebrow">
          <Link href="/">{t("nav.backHome")}</Link>
        </p>
        <p className="eyebrow">{t("dynamic.eyebrow")}</p>
        <h1>{t("dynamic.heading")}</h1>
        <div className="dynamic-card-grid">
          <Link className="dynamic-card" href="/dynamic/promotions">
            <p className="eyebrow">{t("promotions.eyebrow")}</p>
            <h2>{t("promotions.heading")}</h2>
            <p>{t("dynamic.promotionsSummary")}</p>
          </Link>
          {dynamicPages.map((page) => (
            <Link
              className="dynamic-card"
              href={`/dynamic/${encodeURIComponent(page.slug)}`}
              key={page.slug}
            >
              <h2>{uiLocale === "en" ? page.titleEn?.trim() || page.title : page.title}</h2>
              <p>{t("dynamic.view")}</p>
            </Link>
          ))}
          {extraNavItems.map((item) => {
            const target = item.targetValue?.trim() || "";
            return item.targetType === "INTERNAL_PAGE" ? (
              <Link
                className="dynamic-card"
                href={`/dynamic/${encodeURIComponent(target)}`}
                key={`nav-${target}`}
              >
                <h2>{item.label}</h2>
                <p>{t("dynamic.view")}</p>
              </Link>
            ) : (
              <a
                className="dynamic-card"
                href={target}
                target={item.openMode === "NEW_TAB" ? "_blank" : undefined}
                rel={item.openMode === "NEW_TAB" ? "noreferrer" : undefined}
                key={`ext-${item.label}`}
              >
                <h2>{item.label}</h2>
                <p>{t("dynamic.view")}</p>
              </a>
            );
          })}
        </div>
      </main>
      <Footer location={location} />
    </>
  );
}
