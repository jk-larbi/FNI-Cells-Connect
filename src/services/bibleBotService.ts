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

const BOOKS = [
  'Genesis','Exodus','Leviticus','Numbers','Deuteronomy','Joshua','Judges','Ruth',
  '1 Samuel','2 Samuel','1 Kings','2 Kings','1 Chronicles','2 Chronicles','Ezra',
  'Nehemiah','Esther','Job','Psalms','Proverbs','Ecclesiastes','Song of Solomon',
  'Isaiah','Jeremiah','Lamentations','Ezekiel','Daniel','Hosea','Joel','Amos',
  'Obadiah','Jonah','Micah','Nahum','Habakkuk','Zephaniah','Haggai','Zechariah',
  'Malachi','Matthew','Mark','Luke','John','Acts','Romans','1 Corinthians',
  '2 Corinthians','Galatians','Ephesians','Philippians','Colossians',
  '1 Thessalonians','2 Thessalonians','1 Timothy','2 Timothy','Titus','Philemon',
  'Hebrews','James','1 Peter','2 Peter','1 John','2 John','3 John','Jude','Revelation',
] as const;

const BOOK_ALIASES: Record<string, string> = {
  gen:'Genesis',ge:'Genesis',ex:'Exodus',exo:'Exodus',exod:'Exodus',
  lev:'Leviticus',num:'Numbers',deut:'Deuteronomy',deu:'Deuteronomy',
  josh:'Joshua',judg:'Judges',jdg:'Judges',ru:'Ruth',ruth:'Ruth',
  '1sam':'1 Samuel','1sa':'1 Samuel','2sam':'2 Samuel','2sa':'2 Samuel',
  '1kgs':'1 Kings','1ki':'1 Kings','2kgs':'2 Kings','2ki':'2 Kings',
  '1chr':'1 Chronicles','1ch':'1 Chronicles','2chr':'2 Chronicles','2ch':'2 Chronicles',
  ezr:'Ezra',neh:'Nehemiah',est:'Esther',ps:'Psalms',psa:'Psalms',psalm:'Psalms',
  prov:'Proverbs',prv:'Proverbs',eccl:'Ecclesiastes',ecc:'Ecclesiastes',
  song:'Song of Solomon',sos:'Song of Solomon',canticles:'Song of Solomon',
  isa:'Isaiah',jer:'Jeremiah',lam:'Lamentations',ezek:'Ezekiel',eze:'Ezekiel',
  dan:'Daniel',hos:'Hosea',joe:'Joel',amo:'Amos',obad:'Obadiah',jon:'Jonah',
  mic:'Micah',nah:'Nahum',hab:'Habakkuk',zeph:'Zephaniah',hag:'Haggai',
  zech:'Zechariah',mal:'Malachi',matt:'Matthew',mt:'Matthew',mrk:'Mark',
  mk:'Mark',luk:'Luke',lk:'Luke',jhn:'John',jn:'John',act:'Acts',
  rom:'Romans',ro:'Romans','1cor':'1 Corinthians','1co':'1 Corinthians',
  '2cor':'2 Corinthians','2co':'2 Corinthians',gal:'Galatians',eph:'Ephesians',
  phil:'Philippians',php:'Philippians',col:'Colossians','1thess':'1 Thessalonians',
  '1th':'1 Thessalonians','2thess':'2 Thessalonians','2th':'2 Thessalonians',
  '1tim':'1 Timothy','1ti':'1 Timothy','2tim':'2 Timothy','2ti':'2 Timothy',
  tit:'Titus',philem:'Philemon',phm:'Philemon',heb:'Hebrews',jas:'James',
  '1pet':'1 Peter','1pe':'1 Peter','2pet':'2 Peter','2pe':'2 Peter',
  '1jn':'1 John','1jhn':'1 John','2jn':'2 John','2jhn':'2 John',
  '3jn':'3 John','3jhn':'3 John',jud:'Jude',rev:'Revelation',
};

const normalizeBook = (value: string) => value.toLowerCase().replace(/[\s.]/g, '');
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

function parseReference(raw: string): string | null {
  const cleaned = raw.replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim();
  const match = cleaned.match(/^((?:[1-3]\s*)?[a-zA-Z][a-zA-Z\s.]+?)\s+(\d{1,3})(?:[:.](\d{1,3})(?:\s*-\s*(\d{1,3}))?)?$/);
  if (!match) return null;

  const rawBook = normalizeBook(match[1]);
  const canonical = BOOKS.find(book => normalizeBook(book) === rawBook)
    || BOOKS.find(book => normalizeBook(book) === BOOK_ALIASES[rawBook]?.toLowerCase().replace(/[\s.]/g, ''));
  if (!canonical) return null;

  const chapter = Number(match[2]);
  const startVerse = match[3] ? Number(match[3]) : undefined;
  const endVerse = match[4] ? Number(match[4]) : undefined;
  if (chapter < 1 || chapter > 150) return null;
  if (startVerse !== undefined && (startVerse < 1 || startVerse > 176)) return null;
  if (endVerse !== undefined && (endVerse < (startVerse || 1) || endVerse > 176)) return null;

  return startVerse === undefined
    ? `${canonical} ${chapter}`
    : endVerse !== undefined && endVerse !== startVerse
      ? `${canonical} ${chapter}:${startVerse}-${endVerse}`
      : `${canonical} ${chapter}:${startVerse}`;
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
  const { reference: rawReference, version } = extractVersionSuffix(rawQuery, fallbackVersion);
  const reference = parseReference(rawReference);
  if (!reference) {
    throw new Error('Enter a valid Bible reference, for example John 3:16, Rom 8:28, or Psalm 23:1-3.');
  }

  const option = BIBLE_VERSIONS.find(item => item.code === version)!;
  const key = `${version}:${reference.toLowerCase()}`;
  const cached = cache.get(key);
  if (cached) return cached;

  const response = await fetch(
    `https://bible-api.com/${encodeURIComponent(reference)}?translation=${encodeURIComponent(option.apiId)}`,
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
