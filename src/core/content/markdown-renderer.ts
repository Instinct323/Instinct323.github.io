import MarkdownIt, { type Token } from 'markdown-it';
import { katex } from '@mdit/plugin-katex';
import path from 'node:path';
import { BASE_MARKDOWN_IT_OPTIONS } from './markdown-config';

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

