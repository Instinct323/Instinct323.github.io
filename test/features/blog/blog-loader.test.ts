import { describe, expect, it } from 'vitest';
import { parseBlogPost, sortBlogPosts } from '~/features/blog/posts';
import { compareByWeightAndDate } from '~/shared/content/normalize';

describe('post records', () => {
  it('preserves case, frontmatter and source path without rendering', () => {
    const post = parseBlogPost('/content/blog/iDP3/README.md', '---\ntitle: Test\nweight: 3\n---\n\n$x$');
    expect(post).toMatchObject({ slug: 'iDP3', title: 'Test', weight: 3, date: null, content: '$x$', sourcePath: '/content/blog/iDP3/README.md' });
  });

  it('uses slug for equal weights and equal dates, including missing dates', () => {
    for (const date of ['', 'date: 2024-01-01\n']) {
      const b = parseBlogPost('/content/blog/b/README.md', `---\ntitle: B\n${date}weight: 1\n---\nB`);
      const a = parseBlogPost('/content/blog/a/README.md', `---\ntitle: A\n${date}weight: 1\n---\nA`);
      expect(sortBlogPosts([b, a]).map((post) => post.slug)).toEqual(['a', 'b']);
      expect([b, a].map((post) => post.slug)).toEqual(['b', 'a']);
    }
  });
});

describe('blog frontmatter validation', () => {
  const sourcePath = '/content/blog/2025-12-25-post/README.md';

  it('keeps missing date and weight defaults without inferring a date from the slug', () => {
    expect(parseBlogPost(sourcePath, '---\ntitle: Post\n---\nBody'))
      .toMatchObject({ title: 'Post', date: null, weight: 0 });
  });

  it.each(['', 'title: null', 'title: 42', 'title: false', 'title: "   "'])('rejects missing or invalid title: %s', (field) => {
    expect(() => parseBlogPost(sourcePath, `---\n${field}\n---\nBody`))
      .toThrow(`blog title in ${sourcePath}`);
  });

  it.each(['null', '42', 'false', 'not-a-date', '""', '[]'])('rejects invalid date: %s', (value) => {
    expect(() => parseBlogPost(sourcePath, `---\ntitle: Post\ndate: ${value}\n---\nBody`))
      .toThrow(`Invalid blog date in ${sourcePath}`);
  });

  it.each(['null', '"2"', 'false', '.nan', '.inf', '[]'])('rejects invalid weight: %s', (value) => {
    expect(() => parseBlogPost(sourcePath, `---\ntitle: Post\nweight: ${value}\n---\nBody`))
      .toThrow(`blog weight in ${sourcePath}`);
  });

  it('accepts explicit date and finite weight', () => {
    expect(parseBlogPost(sourcePath, '---\ntitle: " Post "\ndate: "2024-01-15"\nweight: -1\n---\nBody'))
      .toMatchObject({ title: 'Post', date: new Date('2024-01-15'), weight: -1 });
  });
});

describe('compareByWeightAndDate', () => {
  it('sorts by weight descending', () => {
    const a = { title: 'A', date: null, content: '', slug: 'a', baseUrl: '', weight: 5 };
    const b = { title: 'B', date: null, content: '', slug: 'b', baseUrl: '', weight: 3 };
    expect(compareByWeightAndDate(a, b)).toBeLessThan(0); // a (weight 5) comes before b (weight 3)
  });

  it('places null dates before non-null dates at same weight', () => {
    const a = { title: 'A', date: null, content: '', slug: 'a', baseUrl: '', weight: 0 };
    const b = { title: 'B', date: new Date('2024-01-01'), content: '', slug: 'b', baseUrl: '', weight: 0 };
    expect(compareByWeightAndDate(a, b)).toBeLessThan(0); // null date comes first
  });

  it('sorts by date descending when weights are equal', () => {
    const a = { title: 'A', date: new Date('2024-02-01'), content: '', slug: 'a', baseUrl: '', weight: 0 };
    const b = { title: 'B', date: new Date('2024-01-01'), content: '', slug: 'b', baseUrl: '', weight: 0 };
    expect(compareByWeightAndDate(a, b)).toBeLessThan(0); // Feb comes before Jan
  });

  it('uses slug as tiebreaker for same weight and null dates', () => {
    const a = { title: 'A', date: null, content: '', slug: 'a', baseUrl: '', weight: 0 };
    const b = { title: 'B', date: null, content: '', slug: 'b', baseUrl: '', weight: 0 };
    expect(compareByWeightAndDate(a, b)).toBeLessThan(0); // 'a' comes before 'b'
  });

  it('returns 0 for identical posts', () => {
    const a = { title: 'A', date: null, content: '', slug: 'a', baseUrl: '', weight: 0 };
    const b = { title: 'A', date: null, content: '', slug: 'a', baseUrl: '', weight: 0 };
    expect(compareByWeightAndDate(a, b)).toBe(0);
  });
});
