import type { Locale } from './locale';

interface Messages {
  [key: string]: string | Messages;
}

function nest(flat: Record<string, string>): Messages {
  const result: Messages = {};
  for (const [key, value] of Object.entries(flat)) {
    const parts = key.split('.');
    let target = result;
    for (const part of parts.slice(0, -1)) {
      if (!target[part]) target[part] = {};
      if (typeof target[part] === 'string') throw new Error(`Conflicting translation key: ${key}`);
      target = target[part] as Messages;
    }
    if (target[parts[parts.length - 1]]) throw new Error(`Duplicate translation key: ${key}`);
    target[parts[parts.length - 1]] = value;
  }
  return result;
}

export async function loadMessages(locale: Locale) {
  const common = (await import(`./resources/${locale}/common.json`)).default;
  const account = (await import(`./resources/${locale}/i18n.account_messages.json`)).default;
  const errors = (await import(`./resources/${locale}/i18n.business_errors.json`)).default;
  return {
    common: nest(common),
    account: nest(account),
    errors: nest(errors),
  };
}
