// Parses a string into text/link segments so links can be rendered as tappable.
// Supports: https://, http://, www., and the app's own "linkapp://" deep links.

const URL_REGEX = /((?:https?:\/\/|www\.)[^\s<>"']+|linkapp:\/\/[^\s<>"']+)/gi;

// Trailing punctuation people naturally type after a link, e.g. "...video/123."
const TRAILING_PUNCT = /[.,;:!?)\]}'"]+$/;

export function extractLinks(text) {
  if (!text || typeof text !== "string") return [];
  const matches = text.match(URL_REGEX) || [];
  return matches.map((raw) => {
    const trimmed = raw.replace(TRAILING_PUNCT, "");
    return {
      raw,
      url: trimmed,
      // e.g. ["linkapp", "video", "6aeb8fc9c14f37289a8d2ef8"]
      parts: trimmed.replace(/^linkapp:\/\//i, "").split(/[/?]/),
    };
  });
}

export function parseSegments(text) {
  if (!text || typeof text !== "string")
    return [{ type: "text", value: text || "" }];

  const segments = [];
  let lastIndex = 0;

  for (const match of text.matchAll(URL_REGEX)) {
    const start = match.index;
    if (start > lastIndex) {
      segments.push({ type: "text", value: text.slice(lastIndex, start) });
    }

    const raw = match[0];
    const trailing = raw.match(TRAILING_PUNCT);
    const trailingLen = trailing ? trailing[0].length : 0;
    const link = raw.slice(0, raw.length - trailingLen);

    segments.push({
      type: "link",
      value: link,
      key: `link-${start}`,
    });
    if (trailingLen > 0) {
      segments.push({
        type: "text",
        value: raw.slice(raw.length - trailingLen),
        key: `punct-${start}`,
      });
    }
    lastIndex = start + raw.length;
  }

  if (lastIndex < text.length) {
    segments.push({ type: "text", value: text.slice(lastIndex) });
  }

  return segments;
}

// Returns an in-app route for app deep links, or null for external URLs.
export function getInternalRoute(url) {
  if (!url) return null;
  const m = url.match(/^linkapp:\/\/video\/([^/?#]+)/i);
  if (m) return `/video/${m[1]}`;
  return null;
}

// Normalizes a link so Linking.openURL can handle it.
export function normalizeUrl(url) {
  if (/^linkapp:\/\//i.test(url)) return url;
  if (/^https?:\/\//i.test(url)) return url;
  return `https://${url}`;
}
