import 'server-only';
import { cookies } from 'next/headers';
import { LOCALE_COOKIE, parseLocale } from './locale';

export async function serverLocale() {
  return parseLocale((await cookies()).get(LOCALE_COOKIE)?.value);
}
