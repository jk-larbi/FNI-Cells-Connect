import React, { useEffect, useMemo, useState } from 'react';
import { ExternalLink, Link2 } from 'lucide-react';

const URL_PATTERN = /(?<![@\w])(?:https?:\/\/|www\.)[^\s<>{}\[\]"']+|(?<![@\w])(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/[^\s<>{}\[\]"']*)?/gi;

function cleanUrl(value: string): string {
  return value.replace(/[),.!?;:]+$/g, '');
}

function toSafeHttpUrl(value: string): string | null {
  const candidate = /^[a-z][a-z0-9+.-]*:\/\//i.test(value) ? value : `https://${value}`;
  try {
    const parsed = new URL(candidate);
    if (!['http:', 'https:'].includes(parsed.protocol)) return null;
    const host = parsed.hostname.toLowerCase();
    if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) return null;
    if (/^(127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(host) || /^172\.(1[6-9]|2\d|3[01])\./.test(host)) return null;
    return parsed.href;
  } catch {
    return null;
  }
}

/** Turns URLs into safe, tappable anchors while preserving all surrounding text. */
export function linkifyMessageText(text: string, keyPrefix = 'message-link'): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  let cursor = 0;
  let match: RegExpExecArray | null;
  URL_PATTERN.lastIndex = 0;

  while ((match = URL_PATTERN.exec(text)) !== null) {
    const raw = cleanUrl(match[0]);
    const href = toSafeHttpUrl(raw);
    const start = match.index;
    if (start > cursor) nodes.push(text.slice(cursor, start));
    if (href) {
      nodes.push(
        <a
          key={`${keyPrefix}-${start}`}
          href={href}
          target="_blank"
          rel="noopener noreferrer nofollow"
          onClick={event => event.stopPropagation()}
          className="font-semibold text-[#216FA8] dark:text-[#8BB5DC] underline decoration-[#8BB5DC]/60 underline-offset-2 break-all hover:text-[#785A1B] dark:hover:text-[#D9BD7B]"
        >
          {raw}
        </a>
      );
      cursor = start + raw.length;
      // The regex may include punctuation which cleanUrl intentionally leaves as plain text.
      if (cursor < start + match[0].length) {
        nodes.push(match[0].slice(raw.length));
        cursor = start + match[0].length;
      }
    } else {
      nodes.push(match[0]);
      cursor = start + match[0].length;
    }
  }

  if (cursor < text.length) nodes.push(text.slice(cursor));
  return nodes;
}

interface LinkMetadata {
  title?: string;
  description?: string;
  image?: string;
  publisher?: string;
  url?: string;
}

interface TelegramLinkPreviewProps {
  text: string;
  isMine?: boolean;
}

/**
 * Telegram-inspired rich preview. Link text remains usable even when a site blocks
 * metadata retrieval; previews are fetched through Microlink's public metadata API.
 */
export const TelegramLinkPreview: React.FC<TelegramLinkPreviewProps> = ({ text, isMine = false }) => {
  const firstUrl = useMemo(() => {
    URL_PATTERN.lastIndex = 0;
    const match = URL_PATTERN.exec(text || '');
    return match ? toSafeHttpUrl(cleanUrl(match[0])) : null;
  }, [text]);
  const [metadata, setMetadata] = useState<LinkMetadata | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!firstUrl) {
      setMetadata(null);
      setFailed(false);
      return;
    }
    const controller = new AbortController();
    setMetadata(null);
    setFailed(false);
    const endpoint = `https://api.microlink.io/?url=${encodeURIComponent(firstUrl)}`;
    void fetch(endpoint, { signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error('Preview unavailable');
        return response.json();
      })
      .then(payload => {
        const data = payload?.data;
        if (payload?.status !== 'success' || !data) throw new Error('Preview unavailable');
        const image = typeof data.image?.url === 'string' ? toSafeHttpUrl(data.image.url) : null;
        setMetadata({
          title: typeof data.title === 'string' ? data.title.slice(0, 180) : undefined,
          description: typeof data.description === 'string' ? data.description.slice(0, 280) : undefined,
          image: image || undefined,
          publisher: typeof data.publisher === 'string' ? data.publisher.slice(0, 80) : undefined,
          url: firstUrl,
        });
      })
      .catch(error => {
        if (error?.name !== 'AbortError') setFailed(true);
      });
    return () => controller.abort();
  }, [firstUrl]);

  if (!firstUrl || failed || !metadata || (!metadata.title && !metadata.description && !metadata.image)) return null;

  const host = (() => {
    try { return new URL(firstUrl).hostname.replace(/^www\./, ''); } catch { return firstUrl; }
  })();

  return (
    <a
      href={firstUrl}
      target="_blank"
      rel="noopener noreferrer nofollow"
      onClick={event => event.stopPropagation()}
      className={`mt-2 block overflow-hidden rounded-xl border transition-colors ${isMine
        ? 'border-white/25 bg-black/10 hover:bg-black/15'
        : 'border-[#DCE6EF] dark:border-[#344154] bg-[#F6FAFD] dark:bg-[#111B28] hover:bg-[#EDF5FC] dark:hover:bg-[#172638]'}`}
      aria-label={`Open link preview: ${metadata.title || host}`}
    >
      {metadata.image && (
        <div className="max-h-48 overflow-hidden bg-black/5 dark:bg-white/5">
          <img src={metadata.image} alt="" loading="lazy" referrerPolicy="no-referrer" className="w-full max-h-48 object-cover" />
        </div>
      )}
      <div className="flex gap-2.5 p-3">
        <div className="mt-0.5 h-8 w-1 shrink-0 rounded-full bg-[#8BB5DC] dark:bg-[#D9BD7B]" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide opacity-70">
            <Link2 className="h-3 w-3 shrink-0" />
            <span className="truncate">{metadata.publisher || host}</span>
            <ExternalLink className="ml-auto h-3 w-3 shrink-0" />
          </div>
          {metadata.title && <p className="mt-1 line-clamp-2 text-sm font-bold leading-snug">{metadata.title}</p>}
          {metadata.description && <p className="mt-1 line-clamp-3 text-xs leading-relaxed opacity-75">{metadata.description}</p>}
          <p className="mt-1 truncate text-[10px] opacity-60">{host}</p>
        </div>
      </div>
    </a>
  );
};

export default TelegramLinkPreview;
