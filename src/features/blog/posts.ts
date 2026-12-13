import { parseMarkdownWithFrontmatter } from '~/shared/content/markdown';
import { compareByWeightAndDate, getDateTime } from '~/shared/content/normalize';

export interface BlogPost {
  title: string;
  date: Date | null;
  content: string;
  slug: string;
  sourcePath: string;
  weight: number;
}

export function extractDateFromSlug(slug: string): Date | null {
  const match = slug.match(/(\d{4})-(\d{2})-(\d{2})/);
  const time = match ? getDateTime(`${match[1]}-${match[2]}-${match[3]}`) : null;
  return time === null ? null : new Date(time);
}

export function parseBlogPost(sourcePath: string, source: string): BlogPost {
  const match = sourcePath.match(/\/blog\/([^/]+)\/README\.md$/);
  if (!match) throw new Error(`Cannot extract slug from path: ${sourcePath}`);
  const slug = match[1];
  const parsed = parseMarkdownWithFrontmatter(source);
  return {
    title: parsed.title ?? slug,
    date: parsed.date ?? extractDateFromSlug(slug),
    content: parsed.content,
    slug,
    sourcePath,
    weight: typeof parsed.data.weight === 'number' ? parsed.data.weight : 0,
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
