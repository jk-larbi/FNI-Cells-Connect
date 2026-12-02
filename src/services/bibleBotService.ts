export type BibleVersionCode = 'KJV' | 'WEB' | 'ASV';

export interface BibleVersionOption {
  code: BibleVersionCode;
  name: string;
  apiId: string;
}

export const BIBLE_VERSIONS: BibleVersionOption[] = [
  { code: 'KJV', name: 'King James Version', apiId: 'kjv' },
  { code: 'WEB', name: 'World English Bible', apiId: 'web' },
  { code: 'ASV', name: 'American Standard Version', apiId: 'asv' },
];

export const BIBLE_BOT_ID = 'fni_bible_bot';
export const BIBLE_BOT_MENTION_USER = {
  id: BIBLE_BOT_ID,
  fullName: 'FNI Bible Bot',
  role: 'Scripture assistant',
  cellName: 'Type a reference such as John 3:16 KJV',
};

export interface BibleLookupResult {
  reference: string;
  version: BibleVersionCode;
  versionName: string;
  text: string;
  verseCount: number;
}

const cache = new Map<string, BibleLookupResult>();

export function extractVersionSuffix(
  raw: string,
  fallback: BibleVersionCode = 'KJV',
): { reference: string; version: BibleVersionCode; detectedInlineVersion: boolean } {
  const match = raw.trim().match(/^(.*?)(?:\s+|\(|\[|,)+(KJV|WEB|ASV)\)?\]?$/i);
  if (!match || !match[1].trim()) {
    return { reference: raw.trim(), version: fallback, detectedInlineVersion: false };
  }
  return {
    reference: match[1].trim(),
    version: match[2].toUpperCase() as BibleVersionCode,
    detectedInlineVersion: true,
  };
}

function cleanText(value: string): string {
  return value.replace(/<sup[^>]*>[\s\S]*?<\/sup>/gi, '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function lookupScripture(
  rawQuery: string,
  fallbackVersion: BibleVersionCode = 'KJV',
  signal?: AbortSignal,
): Promise<BibleLookupResult> {
  const { reference, version } = extractVersionSuffix(rawQuery, fallbackVersion);
  if (!reference || reference.length > 100 || !/^[\p{L}\d\s.:,;–—-]+$/u.test(reference)) {
    throw new Error('Enter a Bible reference such as John 3:16 or Psalm 23:1-3.');
  }

  const option = BIBLE_VERSIONS.find(item => item.code === version)!;
  const key = `${version}:${reference.toLowerCase()}`;
  const cached = cache.get(key);
  if (cached) return cached;

  const response = await fetch(
    `https://bible-api.com/${encodeURIComponent(reference)}?translation=${option.apiId}`,
    { signal, headers: { Accept: 'application/json' } },
  );
  if (!response.ok) {
    throw new Error(`Could not load “${reference}” in ${version}. Please check the reference and try again.`);
  }

  const payload = await response.json() as {
    reference?: string;
    text?: string;
    verses?: Array<{ verse: number; text: string }>;
    error?: string;
  };
  if (payload.error || (!payload.text && !payload.verses?.length)) {
    throw new Error(payload.error || 'That scripture reference was not found.');
  }

  const verses = Array.isArray(payload.verses) ? payload.verses : [];
  const selected = verses.length > 10 ? verses.slice(0, 10) : verses;
  const text = selected.length > 1
    ? selected.map(item => `[${item.verse}] ${cleanText(item.text)}`).join(' ')
    : cleanText(selected[0]?.text || payload.text || '');
  const result: BibleLookupResult = {
    reference: payload.reference || reference,
    version,
    versionName: option.name,
    text: `${text}${verses.length > selected.length ? ' … (first 10 verses shown)' : ''}`,
    verseCount: selected.length || 1,
  };
  cache.set(key, result);
  return result;
}

export function formatBibleShareMessage(result: BibleLookupResult): string {
  return `📖 ${result.reference} (${result.version})\n“${result.text}”`;
}
