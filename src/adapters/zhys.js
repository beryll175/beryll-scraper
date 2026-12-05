import { cleanText, safeSameHostUrl, parseNumber, textFromNode, makeChapter } from './shared.js';

const HOST = 'zhys.tw';
const CONTENT_SELECTOR = '#article-content.reader-text, .article-content.reader-text';
const REMOVE_FROM_CONTENT = [
  '.reader-title', '.reader-toolbar', '.chapter-nav', '.reader-actions',
  '.ad', '.ads', '.advertisement', '.sponsored', '[class*="banner"]'
];

export function matches(input) {
  try {
    const url = input instanceof URL ? input : new URL(input);
    const host = url.hostname.toLowerCase();
    return host === HOST || host.endsWith('.' + HOST);
  } catch {
    return false;
  }
}

function getNovelTitle(doc) {
  const raw = cleanText(
    doc.querySelector('meta[property="og:novel:book_name"]')?.content ||
    doc.querySelector('h1')?.textContent ||
    doc.title
  );
  return raw.replace(/^《\s*|\s*》$/g, '').replace(/\s*-\s*免費小說\s*$/, '').trim();
}

function getDirectoryLinks(doc, pageUrl) {
  const items = [];
  const seenResponsiveCopies = new Set();

  doc.querySelectorAll('#full-catalog a[href], .catalog-wrap a[href]').forEach(a => {
    const url = safeSameHostUrl(a.getAttribute('href'), pageUrl);
    const title = cleanText(a.getAttribute('title') || a.textContent);
    if (!url || !title || url === new URL(pageUrl).href) return;

    // ZHYS renders the same catalogue twice for responsive layouts.
    // Collapse exact repeated URLs, but retain distinct URLs even when titles/numbers match.
    if (seenResponsiveCopies.has(url)) return;
    seenResponsiveCopies.add(url);
    items.push({ number: parseNumber(title), title, url });
  });

  return items;
}

export function extractChapter(doc, pageUrl, fallbackTitle = '') {
  const node = doc.querySelector(CONTENT_SELECTOR);
  if (!node) throw new Error('ZHYS chapter content not found: expected #article-content.reader-text or .article-content.reader-text.');

  const title = cleanText(
    doc.querySelector('.reader-title')?.textContent ||
    doc.querySelector('h1')?.textContent ||
    fallbackTitle ||
    doc.title
  );
  const text = textFromNode(node, REMOVE_FROM_CONTENT);
  return makeChapter(pageUrl, title, text, parseNumber(title) ?? parseNumber(fallbackTitle));
}

export function inspectZhys(doc, pageUrl) {
  const chapters = getDirectoryLinks(doc, pageUrl);
  const chapter = doc.querySelector(CONTENT_SELECTOR)
    ? extractChapter(doc, pageUrl)
    : null;

  const title = chapter
    ? cleanText(doc.querySelector('.reader-card h2, .reader-card .book-title, a[href*="/book/"]')?.textContent || getNovelTitle(doc))
    : getNovelTitle(doc);

  const author = cleanText(
    doc.querySelector('[itemprop="author"]')?.textContent ||
    doc.querySelector('.book-author')?.textContent ||
    ''
  );
  const description = cleanText(
    doc.querySelector('meta[name="description"]')?.content || ''
  );

  return {
    kind: chapter ? 'chapter' : chapters.length ? 'directory' : 'unknown',
    title,
    author,
    description,
    chapters,
    directoryPages: [],
    chapter
  };
}

export const zhysAdapter = {
  id: 'zhys',
  label: 'ZHYS',
  matches,
  inspect: inspectZhys,
  extractChapter
};
