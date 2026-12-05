import { cleanText, safeSameHostUrl, parseNumber, textFromNode, makeChapter } from './shared.js';

const HOST = 'spudnovel.com';
const CONTENT_SELECTOR = '.entry-content';

export function matches(input) {
  try {
    const url = input instanceof URL ? input : new URL(input);
    return url.hostname.toLowerCase() === HOST || url.hostname.toLowerCase().endsWith('.' + HOST);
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
  return raw
    .replace(/^《\s*|\s*》$/g, '')
    .replace(/全文免费阅读.*$/i, '')
    .replace(/免费阅读.*$/i, '')
    .replace(/[_-]土豆小说网$/i, '')
    .trim();
}

function getDirectoryLinks(doc, pageUrl) {
  const items = [];
  const seen = new Set();

  doc.querySelectorAll('.book-catalog a[href]').forEach(a => {
    const url = safeSameHostUrl(a.getAttribute('href'), pageUrl);
    const title = cleanText(a.getAttribute('title') || a.textContent);
    if (!url || !title || url === new URL(pageUrl).href || seen.has(url)) return;
    seen.add(url);
    items.push({ number: parseNumber(title), title, url });
  });

  return items;
}

export function extractChapter(doc, pageUrl, fallbackTitle = '') {
  const node = doc.querySelector(CONTENT_SELECTOR);
  if (!node) throw new Error('SpudNovel chapter content not found: expected .entry-content.');

  const title = cleanText(
    doc.querySelector('h1')?.textContent ||
    fallbackTitle ||
    doc.title
  );
  const text = textFromNode(node, [
    '.ad', '.ads', '.advertisement', '.sponsored',
    '.chapter-nav', '.entry-navigation', '.share'
  ]);
  return makeChapter(pageUrl, title, text, parseNumber(title) ?? parseNumber(fallbackTitle));
}

export function inspectSpudNovel(doc, pageUrl) {
  const chapters = getDirectoryLinks(doc, pageUrl);
  const chapter = doc.querySelector(CONTENT_SELECTOR)
    ? extractChapter(doc, pageUrl)
    : null;

  const title = chapter
    ? cleanText(doc.querySelector('.content h1, .book-title')?.textContent || getNovelTitle(doc))
    : getNovelTitle(doc);
  const author = cleanText(
    doc.querySelector('[itemprop="author"]')?.textContent ||
    doc.querySelector('.book-author')?.textContent ||
    ''
  );
  const description = cleanText(doc.querySelector('meta[name="description"]')?.content || '');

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

export const spudNovelAdapter = {
  id: 'spudnovel',
  label: 'SpudNovel',
  matches,
  inspect: inspectSpudNovel,
  extractChapter
};
