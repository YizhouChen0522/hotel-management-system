import { getRequestConfig } from 'next-intl/server';
import { serverLocale } from './server-locale';
import { loadMessages } from './resource-loader';

export default getRequestConfig(async () => {
  const locale = await serverLocale();
  return { locale, messages: await loadMessages(locale) };
});
