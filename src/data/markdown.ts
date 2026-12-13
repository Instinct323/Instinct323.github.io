import { existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { renderResolvedMarkdown, type MarkdownResourceResolver } from '~/core/content/markdown-renderer';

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
