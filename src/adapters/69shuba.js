import { cleanText, safeSameHostUrl, parseNumber, textFromNode, makeChapter } from './shared.js';

const HOST = '69shuba.com';
const CONTENT_SELECTOR = '.txtnav';

export function matches(input) {
  try {
    const url = input instanceof URL ? input : new URL(input);
    const host = url.hostname.toLowerCase();
    return host === HOST || host.endsWith('.' + HOST);
  } catch {
    return false;
  }
}

function getNovelId(pageUrl) {
  const match = new URL(pageUrl).pathname.match(/^\\/(?:book|txt)\\/(\\d+)(?:\\/|$)/i);
  return match?.[1] || null;
}

function getDirectoryLinks(doc, pageUrl) {
  const novelId = getNovelId(pageUrl);
  if (!novelId) return [];

  const items = [];
  const seen = new Set();

  // Catalogue entries link directly to /txt/{novelId}/{chapterId}.
  doc.querySelectorAll('a[href*="/txt/"]').forEach(a => {
    const url = safeSameHostUrl(a.getAttribute('href'), pageUrl);
    if (!url) return;

    const parsed = new URL(url);
    const match = parsed.pathname.match(/^\\/txt\\/(\\d+)\\/(\\d+)\\/?$/i);
    if (!match || match[1] !== novelId || seen.has(parsed.href)) return;

    const title = cleanText(a.textContent || a.getAttribute('title') || '');
    if (!title) return;

    seen.add(parsed.href);
    items.push({
      number: parseNumber(title),
      title,
      url: parsed.href
    });
  });

  return items;
}

export function extractChapter(doc, pageUrl, fallbackTitle = '') {
  const node = doc.querySelector(CONTENT_SELECTOR);
  if (!node) {
    throw new Error('69书吧 chapter content not found: expected .txtnav.');
  }

  const title = cleanText(
    doc.querySelector('h1')?.textContent ||
    node.querySelector('h1, h2')?.textContent ||
    fallbackTitle ||
    doc.title
  ).replace(/\\s*[-|｜].*$/, '').trim();

  const content = node.cloneNode(true);
  content.querySelectorAll('h1, h2, .txtinfo, .readbtn, .page1, .bottom, .top, .ad, .ads, script, style').forEach(el => el.remove());

  const text = textFromNode(content, [
    'a', '.chapter-nav', '.chapter-tools', '.pagination', '.recommend'
  ]);

  return makeChapter(
    pageUrl,
    title || fallbackTitle || 'Chapter',
    text,
    parseNumber(title) ?? parseNumber(fallbackTitle)
  );
}

export function inspect69Shuba(doc, pageUrl) {
  const isChapterUrl = /^\\/txt\\/\\d+\\/\\d+\\/?$/i.test(new URL(pageUrl).pathname);
  const chapterNode = doc.querySelector(CONTENT_SELECTOR);
  const chapter = isChapterUrl && chapterNode ? extractChapter(doc, pageUrl) : null;
  const chapters = chapter ? [] : getDirectoryLinks(doc, pageUrl);

  const title = cleanText(
    doc.querySelector('h1')?.textContent ||
    doc.querySelector('meta[property="og:title"]')?.content ||
    doc.title
  ).replace(/\\s*[,，].*$/, '').replace(/最新章节列表.*$/, '').trim();

  const author = cleanText(
    doc.querySelector('meta[name="author"]')?.content ||
    doc.querySelector('.author')?.textContent ||
    ''
  );

  const description = cleanText(
    doc.querySelector('meta[name="description"]')?.content ||
    doc.querySelector('meta[property="og:description"]')?.content ||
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

export const shuba69Adapter = {
  id: '69shuba',
  label: '69书吧 (69shuba.com)',
  matches,
  inspect: inspect69Shuba,
  extractChapter
};
