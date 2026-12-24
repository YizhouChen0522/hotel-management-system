'use client';
import { useTranslations } from 'next-intl';

import { useLocale } from './LocaleProvider';

export function LocaleSwitcher() {
  const { locale, setLocale } = useLocale();
  const t = useTranslations('common');

  function change(next: 'zh-CN' | 'en') {
    setLocale(next);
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
