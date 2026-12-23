import { cleanText, safeSameHostUrl, parseNumber, textFromNode, makeChapter } from './shared.js';

const HOST = 'jjwxc.net';
const CONTENT_SELECTOR = '.noveltext';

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
  return new URL(pageUrl).searchParams.get('novelid');
}

function getDirectoryLinks(doc, pageUrl) {
  const novelId = getNovelId(pageUrl);
  if (!novelId) return [];

  const items = [];
  doc.querySelectorAll('tr[itemprop="chapter"] a[itemprop="url"][href]').forEach(a => {
    const url = safeSameHostUrl(a.getAttribute('href'), pageUrl);
    if (!url) return;

    const parsed = new URL(url);
    // Jinjiang's directory HTML emits HTTP links even when the directory is
    // opened over HTTPS. Keep chapter requests on the current page's scheme
    // so the bookmarklet treats them as same-origin.
    parsed.protocol = new URL(pageUrl).protocol;
    if (parsed.searchParams.get('novelid') !== novelId || !parsed.searchParams.has('chapterid')) return;

    const title = cleanText(a.textContent);
    if (!title || /\[\s*VIP\s*\]/i.test(title)) return;

    const row = a.closest('tr[itemprop="chapter"]');
    const numberCell = row?.querySelector('td:first-child');
    const number = Number(cleanText(numberCell?.textContent || ''));
    if (!Number.isInteger(number) || number < 1) return;

    items.push({ number, title, url: parsed.href });
  });

  return items;
}

export function extractChapter(doc, pageUrl, fallbackTitle = '') {
  const node = doc.querySelector(CONTENT_SELECTOR);
  if (!node) throw new Error('Jinjiang chapter content not found: expected .noveltext.');

  const title = cleanText(
    node.querySelector('h2')?.textContent ||
    node.querySelector('h3')?.textContent ||
    doc.querySelector('h2')?.textContent ||
    fallbackTitle ||
    doc.title
  );

  const chapterId = Number(new URL(pageUrl).searchParams.get('chapterid'));
  // Jinjiang places several reading controls inside or immediately alongside
  // the chapter container. Remove only exact UI labels so genuine story text
  // and author notes are preserved.
  const content = node.cloneNode(true);
  const uiLabels = new Set([
    '添加书签',
    '推荐给朋友',
    '投诉',
    '文章收藏',
    '为收藏文章分类',
    '插入书签',
    '显示所有文的作话',
    '请稍候'
  ]);
  content.querySelectorAll('*').forEach(el => {
    if (uiLabels.has(cleanText(el.textContent)) && !el.children.length) el.remove();
  });

  const text = textFromNode(content, [
    'a',
    '.readsmall',
    '.readbtn',
    '.chapter-tools',
    '.chapter-action',
    'h1',
    'h2'
  ]);

  return makeChapter(pageUrl, title, text, parseNumber(title) ?? parseNumber(fallbackTitle) ?? (Number.isInteger(chapterId) && chapterId > 0 ? chapterId : null));
}

export function inspectJjwxc(doc, pageUrl) {
  const chapterNode = doc.querySelector(CONTENT_SELECTOR);
  const chapter = chapterNode ? extractChapter(doc, pageUrl) : null;
  const chapters = chapter ? [] : getDirectoryLinks(doc, pageUrl);

  const title = cleanText(
    doc.querySelector('h1[itemprop="name"]')?.textContent ||
    doc.querySelector('meta[property="og:title"]')?.content ||
    doc.title
  ).replace(/\s*[|｜].*$/, '').trim();

  const author = cleanText(
    doc.querySelector('[itemprop="author"] [itemprop="name"]')?.textContent ||
    doc.querySelector('meta[name="author"]')?.content ||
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

export const jjwxcAdapter = {
  id: 'jjwxc',
  label: 'Jinjiang Literature City / 晋江文学城 (free chapters only)',
  matches,
  inspect: inspectJjwxc,
  extractChapter
};
