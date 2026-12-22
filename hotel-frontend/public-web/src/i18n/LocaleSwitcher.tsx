'use client';

import { useRouter } from 'next/navigation';
import { useLocale } from './LocaleProvider';

export function LocaleSwitcher() {
  const router = useRouter();
  const { locale, setLocale, t } = useLocale();

  function change(next: 'zh-CN' | 'en') {
    setLocale(next);
    router.refresh();
  }

  return (
    <div className="locale-switcher" role="group" aria-label="Language / 语言">
      <button type="button" aria-pressed={locale === 'zh-CN'} onClick={() => change('zh-CN')}>
        {t('common.chinese')}
      </button>
      <button type="button" aria-pressed={locale === 'en'} onClick={() => change('en')}>
        {t('common.english')}
      </button>
    </div>
  );
}
