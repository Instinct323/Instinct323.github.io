import type { APIRoute } from 'astro';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { lookup } from 'mrmime';
import { renderArticle, renderIntroduction } from '~/shared/content/markdown';
import { posts } from '~/features/blog/posts';
import introductionRaw from '/content/about/introduction.md?raw';

const attachments = new Set([
  ...renderIntroduction(introductionRaw).attachments,
  ...posts.flatMap((post) => renderArticle(post.content, post.sourcePath).attachments),
]);
const publishedAttachments = new Map([...attachments].map((sourcePath) => [sourcePath.slice('/content/'.length), sourcePath]));

export function getStaticPaths() {
  return [...publishedAttachments.keys()].map((attachmentPath) => ({ params: { path: attachmentPath } }));
}

export const GET: APIRoute = ({ params }) => {
  // Only parser-discovered assets are readable, including during development.
  const sourcePath = publishedAttachments.get(params.path!);
  if (!sourcePath) return new Response(null, { status: 404 });
  const bytes = readFileSync(path.resolve(`.${sourcePath}`));
  return new Response(new Uint8Array(bytes), {
    headers: { 'Content-Type': lookup(sourcePath) ?? 'application/octet-stream' },
  });
};
