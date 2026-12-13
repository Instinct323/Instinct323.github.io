import { parseMarkdownWithFrontmatter } from '~/shared/content/markdown';
import { compareByWeightAndDate } from '~/shared/content/normalize';
import { assertFiniteNumber, assertString } from '~/shared/validation';

export interface BlogPost {
  title: string;
  date: Date | null;
  content: string;
  slug: string;
  sourcePath: string;
  weight: number;
}

export function parseBlogPost(sourcePath: string, source: string): BlogPost {
  const match = sourcePath.match(/\/blog\/([^/]+)\/README\.md$/);
  if (!match) throw new Error(`Cannot extract slug from path: ${sourcePath}`);
  const slug = match[1];
  const parsed = parseMarkdownWithFrontmatter(source);
  if (parsed.data.date !== undefined && (!parsed.date || !Number.isFinite(parsed.date.getTime()))) {
    throw new Error(`Invalid blog date in ${sourcePath}`);
  }

  return {
    title: assertString(parsed.data.title, `blog title in ${sourcePath}`),
    date: parsed.date,
    content: parsed.content,
    slug,
    sourcePath,
    weight: parsed.data.weight === undefined ? 0 : assertFiniteNumber(parsed.data.weight, `blog weight in ${sourcePath}`),
  };
}

export function sortBlogPosts(posts: BlogPost[]): BlogPost[] {
  return [...posts].sort((a, b) => compareByWeightAndDate(a, b) || a.slug.localeCompare(b.slug));
}

const modules = import.meta.glob<string>('/content/blog/*/README.md', {
  eager: true, query: '?raw', import: 'default',
});

export const posts = sortBlogPosts(Object.entries(modules).map(([sourcePath, source]) => parseBlogPost(sourcePath, source)));
if (posts.length === 0) throw new Error('No blog posts found in content/blog/*/README.md');

export function postHref(post: Pick<BlogPost, 'slug'>): string {
  return `/blog/${encodeURIComponent(post.slug)}/`;
}
