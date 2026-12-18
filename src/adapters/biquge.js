import { cleanText, safeSameHostUrl, parseNumber, textFromNode, makeChapter } from './shared.js';

const HOST = 'biquge.tw';
const CONTENT_SELECTOR = '#chaptercontent';

// Biquge book overview pages use /book/{bookId}.html.
// Actual chapter pages use /book/{bookId}/{chapterId}.html.
function isChapterUrl(input) {
  try {
    const url = input instanceof URL ? input : new URL(input);
    return /^\/book\/\d+\/\d+\.html$/i.test(url.pathname);
  } catch {
    return false;
  }
}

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
    doc.querySelector('.list-chapter h1 a')?.textContent ||
    doc.querySelector('.list-chapter h1')?.textContent ||
    doc.title
  );
  return raw.replace(/^《\s*|\s*》$/g, '').replace(/\s*最新章节.*$/, '').trim();
}

function getDirectoryLinks(doc, pageUrl) {
  const items = [];
  doc.querySelectorAll('.booklist a[href]').forEach(a => {
    const url = safeSameHostUrl(a.getAttribute('href'), pageUrl);
    const title = cleanText(a.getAttribute('title') || a.textContent);

    // Ignore book overview links and other non-chapter URLs.
    if (!url || !title || !isChapterUrl(url)) return;

    // Keep different URLs even when chapter titles or numbers are identical.
    items.push({ number: parseNumber(title), title, url });
  });
  return items;
}

export function extractChapter(doc, pageUrl, fallbackTitle = '') {
  if (!isChapterUrl(pageUrl)) {
    throw new Error('Biquge URL is not a chapter page.');
  }

  const node = doc.querySelector(CONTENT_SELECTOR);
  if (!node) throw new Error('Biquge chapter content not found: expected #chaptercontent.');

  const title = cleanText(
    doc.querySelector('.container h1')?.textContent ||
    doc.querySelector('h1')?.textContent ||
    fallbackTitle ||
    doc.title
  );
  const text = textFromNode(node, ['.ad', '.ads', '.advertisement', '.chapter-nav', '.read-page']);
  return makeChapter(pageUrl, title, text, parseNumber(title) ?? parseNumber(fallbackTitle));
}

export function inspectBiquge(doc, pageUrl) {
  const chapters = getDirectoryLinks(doc, pageUrl);
  const chapter = isChapterUrl(pageUrl) && doc.querySelector(CONTENT_SELECTOR)
    ? extractChapter(doc, pageUrl)
    : null;

  const title = getNovelTitle(doc);
  const author = cleanText(
    doc.querySelector('meta[property="og:novel:author"]')?.content ||
    doc.querySelector('.book-author')?.textContent ||
    doc.querySelector('.list-chapter h2 a[title]')?.textContent ||
    ''
  );
  const description = cleanText(
    doc.querySelector('meta[property="og:description"]')?.content ||
    doc.querySelector('meta[name="description"]')?.content ||
    ''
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

export const biqugeAdapter = {
  id: 'biquge',
  label: 'Biquge (笔趣阁)',
  matches,
  inspect: inspectBiquge,
  extractChapter
};
