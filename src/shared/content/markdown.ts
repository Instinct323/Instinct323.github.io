import { existsSync, statSync } from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';
import MarkdownIt, { type Token } from 'markdown-it';
import { katex } from '@mdit/plugin-katex';
import { getDateTime } from './normalize';

/**
 * Conservative defaults for all markdown-it instances.
 * - html: false — prevents XSS from raw HTML in user content.
 * - xhtmlOut: false — no XHTML-style self-closing tags needed.
 * - breaks: false — single newlines must not become <br> tags.
 * - linkify: false — URLs must not be auto-linked without explicit syntax.
 * - typographer: false — smart quotes must not replace straight quotes.
 */
export const BASE_MARKDOWN_IT_OPTIONS = {
  html: false,
  xhtmlOut: false,
  breaks: false,
  linkify: false,
  typographer: false,
};

export interface ParseMarkdownResult {
  title: string | null;
  date: Date | null;
  content: string;
  data: Record<string, unknown>;
}

function parseDateFromFrontmatter(data: Record<string, unknown> | undefined): Date | null {
  const rawDate = data?.date;
  const time = getDateTime(rawDate instanceof Date || typeof rawDate === 'string' ? rawDate : null);
  return time !== null ? new Date(time) : null;
}

export function parseMarkdownWithFrontmatter(markdown: string): ParseMarkdownResult {
  const parsed = matter(markdown);
  const title = parsed.data?.title;
  const trimmedTitle = typeof title === 'string' ? title.trim() : '';
  const validTitle = trimmedTitle || null;
  const date = parseDateFromFrontmatter(parsed.data);

  return {
    title: validTitle,
    date,
    content: parsed.content.trim(),
    data: parsed.data ?? {},
  };
}

const md = new MarkdownIt(BASE_MARKDOWN_IT_OPTIONS);
const articleMd = new MarkdownIt(BASE_MARKDOWN_IT_OPTIONS).use(katex);

export type MarkdownResourceResolver = (_sourcePath: string) => { url: string; attachment: boolean } | undefined;

export function renderResolvedMarkdown(
  source: string,
  sourcePath: string,
  resolveResource: MarkdownResourceResolver,
  math = false,
): { html: string; hasMath: boolean; attachments: string[] } {
  const parser = math ? articleMd : md;
  const env = {};
  const tokens = parser.parse(source, env);
  const attachments = new Set<string>();
  let hasMath = false;
  function visit(token: Token): void {
    if (token.type === 'math_inline' || token.type === 'math_block') hasMath = true;
    for (const attribute of ['src', 'href']) {
      const reference = token.attrGet(attribute);
      if (reference === null || /^(?:[a-z][a-z\d+.-]*:|\/\/|#|\/)/i.test(reference)) continue;
      const resolved = new URL(reference, `https://content.invalid${sourcePath}`);
      const pathname = path.posix.normalize(decodeURIComponent(resolved.pathname));
      const resource = resolveResource(pathname);
      if (!resource) throw new Error(`Unresolved Markdown reference "${reference}" in ${sourcePath}`);
      if (resource.attachment) attachments.add(pathname);
      token.attrSet(attribute, `${resource.url}${resolved.search}${resolved.hash}`);
    }
    token.children?.forEach(visit);
  }
  tokens.forEach(visit);
  return { html: parser.renderer.render(tokens, parser.options, env), hasMath, attachments: [...attachments] };
}

// Resolve only referenced names; About never loads blog bodies or scans photography.
export const resolveMarkdownResource: MarkdownResourceResolver = (sourcePath) => {
  if (sourcePath !== path.posix.normalize(sourcePath)) return undefined;
  const attachment = /^\/content\/(?:about|blog\/[^/]+)\/assets\/.+/.test(sourcePath);
  const article = /^\/content\/blog\/[^/]+\/README\.md$/.test(sourcePath);
  if (!attachment && !article) return undefined;
  const file = path.resolve(`.${sourcePath}`);
  if (!existsSync(file) || !statSync(file).isFile()) return undefined;
  return {
    url: attachment
      ? `/markdown-assets/${sourcePath.slice('/content/'.length).split('/').map(encodeURIComponent).join('/')}`
      : `/blog/${encodeURIComponent(sourcePath.split('/')[3])}/`,
    attachment,
  };
};

const rendered = new Map<string, { source: string; result: ReturnType<typeof renderResolvedMarkdown> }>();

function renderContent(source: string, sourcePath: string, math: boolean) {
  const key = `${math}:${sourcePath}`;
  const cached = rendered.get(key);
  if (cached?.source === source) return cached.result;
  const result = renderResolvedMarkdown(source, sourcePath, resolveMarkdownResource, math);
  rendered.set(key, { source, result });
  return result;
}

export function renderIntroduction(source: string) {
  return renderContent(source, '/content/about/introduction.md', false);
}

export function renderArticle(source: string, sourcePath: string) {
  return renderContent(source, sourcePath, true);
}
