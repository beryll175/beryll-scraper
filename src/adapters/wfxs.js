import { cleanText, safeSameHostUrl, parseNumber, textFromNode, makeChapter } from './shared.js';

const HOST = 'wfxs.tw';
const CONTENT_SELECTOR = '#read_conent_box, .chapter-content .content';

export function matches(input) {
  try {
    const url = input instanceof URL ? input : new URL(input);
    const host = url.hostname.toLowerCase();
    return host === HOST || host.endsWith('.' + HOST);
  } catch {
    return false;
  }
}

function getBookId(pageUrl) {
  const match = new URL(pageUrl).pathname.match(/^\/(?:booklist|xiaoshuo)\/(\d+)(?:\/|\.html)/);
  return match?.[1] || null;
}

function getDirectoryLinks(doc, pageUrl, bookId) {
  const items = [];
  const chapterPath = new RegExp('^/xiaoshuo/' + bookId + '/\\d+/?$');

  doc.querySelectorAll('#html_box a[href], #readerlists a[href]').forEach(a => {
    const url = safeSameHostUrl(a.getAttribute('href'), pageUrl);
    const title = cleanText(a.textContent);
    if (!url || !title || !chapterPath.test(new URL(url).pathname)) return;
    items.push({ number: parseNumber(title), title, url });
  });

  return items;
}

function getDirectoryPages(doc, pageUrl, bookId) {
  const pages = [];
  const pagePath = new RegExp('^/booklist/' + bookId + '/\\d+\\.html$');

  doc.querySelectorAll('#chapter_min_list_box a[href]').forEach(a => {
    const url = safeSameHostUrl(a.getAttribute('href'), pageUrl);
    if (!url) return;

    const parsed = new URL(url);
    if (pagePath.test(parsed.pathname)) pages.push({ url });
  });

  return pages;
}

export function extractChapter(doc, pageUrl, fallbackTitle = '') {
  const node = doc.querySelector(CONTENT_SELECTOR);
  if (!node) throw new Error('WFXS chapter content not found: expected #read_conent_box or .chapter-content .content.');

  const title = cleanText(
    doc.querySelector('article.article-box h1.title')?.textContent ||
    doc.querySelector('.chapter-content h1')?.textContent ||
    doc.querySelector('h1.title')?.textContent ||
    fallbackTitle ||
    doc.title
  );
  const text = textFromNode(node, ['.ad', '.ads', '.advertisement', '.share-button-container']);
  return makeChapter(pageUrl, title, text, parseNumber(title) ?? parseNumber(fallbackTitle));
}

export function inspectWfxs(doc, pageUrl) {
  const bookId = getBookId(pageUrl);
  const chapterNode = doc.querySelector(CONTENT_SELECTOR);
  const chapter = chapterNode ? extractChapter(doc, pageUrl) : null;
  const chapters = !chapter && bookId ? getDirectoryLinks(doc, pageUrl, bookId) : [];

  const title = cleanText(
    doc.querySelector('meta[property="og:novel:book_name"]')?.content ||
    doc.querySelector('meta[property="og:title"]')?.content ||
    doc.querySelector('.chapter-content h1')?.textContent ||
    doc.querySelector('h1')?.textContent ||
    doc.title
  ).replace(/\s*\([^)]*\)\s*\/.*$/, '').trim();

  const author = cleanText(doc.querySelector('meta[property="og:novel:author"]')?.content || '');
  const description = cleanText(
    doc.querySelector('meta[property="og:description"]')?.content ||
    doc.querySelector('meta[name="description"]')?.content || ''
  );

  return {
    kind: chapter ? 'chapter' : chapters.length ? 'directory' : 'unknown',
    title,
    author,
    description,
    chapters,
    directoryPages: !chapter && bookId ? getDirectoryPages(doc, pageUrl, bookId) : [],
    chapter
  };
}

export const wfxsAdapter = {
  id: 'wfxs',
  label: 'WFXS / 微風小說網',
  matches,
  inspect: inspectWfxs,
  extractChapter
};
