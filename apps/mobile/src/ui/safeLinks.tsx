import type { ReactNode } from 'react';

const HTTPS_URL_PATTERN = /(https:\/\/[^\s<>"{}|\\^`[\]]+)/g;

export function isSafeHttpsUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('https://')) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function splitTrailingPunctuation(token: string): { url: string; trailing: string } {
  let url = token;
  let trailing = '';
  while (url.length > 'https://'.length && /[.,!?;:)\]]$/.test(url)) {
    trailing = url.slice(-1) + trailing;
    url = url.slice(0, -1);
  }
  return { url, trailing };
}

/**
 * Renders plain text with clickable https:// links ONLY.
 * Never parses or injects HTML. Non-https URLs remain plain text.
 */
export function SafeTextWithLinks({ text }: { text: string }): ReactNode {
  if (!text) return null;
  const parts = text.split(HTTPS_URL_PATTERN);
  return parts.map((part, index) => {
    if (!part.startsWith('https://')) {
      return <span key={index}>{part}</span>;
    }
    const { url, trailing } = splitTrailingPunctuation(part);
    const safe = isSafeHttpsUrl(url);
    if (!safe) {
      return <span key={index}>{part}</span>;
    }
    return (
      <span key={index}>
        <a
          href={safe}
          target="_blank"
          rel="noopener noreferrer"
          className="link-inline link-https"
        >
          {url}
        </a>
        {trailing}
      </span>
    );
  });
}
