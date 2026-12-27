'use client';
import { useLocale as useIntlLocale, useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { LOCALE_COOKIE, parseLocale, type Locale } from './locale';

export function LocaleSwitcher() {
  const locale = parseLocale(useIntlLocale());
  const t = useTranslations('common');
  const router = useRouter();

  function change(next: Locale) {
    document.cookie = `${LOCALE_COOKIE}=${next}; Path=/; Max-Age=31536000; SameSite=Lax`;
    document.documentElement.lang = next;
    router.refresh();
  }

  return (
    <div className="locale-switcher" role="group" aria-label={t('common.language')}>
      <button type="button" aria-pressed={locale === 'zh-CN'} onClick={() => change('zh-CN')}>
        {t('common.chinese')}
      </button>
      <button type="button" aria-pressed={locale === 'en'} onClick={() => change('en')}>
        {t('common.english')}
      </button>
    </div>
  );
}
