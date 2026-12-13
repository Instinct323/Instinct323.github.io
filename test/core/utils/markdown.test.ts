import { describe, expect, it } from 'vitest';
import { parseMarkdownWithFrontmatter } from '~/core/content/markdown';
import { renderResolvedMarkdown, type MarkdownResourceResolver } from '~/core/content/markdown-renderer';
import { resolveMarkdownResource, renderArticle, renderIntroduction } from '~/data/markdown';

describe('Markdown rendering', () => {
  it('renders basic markdown', () => {
    const input = '# Hello\n\nThis is **bold** text.';
    const result = renderIntroduction(input).html;
    expect(result).toContain('<h1>Hello</h1>');
    expect(result).toContain('<strong>bold</strong>');
  });

  it('resolves About attachments and article links without enabling math', () => {
    const result = renderResolvedMarkdown(
      '![photo](<assets/my image.png?q=1&size=2#view>)\n\n[Post](../blog/post1/README.md#intro)\n\n$x$\n\n<script>alert(1)</script>',
      '/content/about/introduction.md',
      (sourcePath) => new Map([
        ['/content/about/assets/my image.png', { url: '/markdown-assets/about/assets/my%20image.png', attachment: true }],
        ['/content/blog/post1/README.md', { url: '/blog/post1/', attachment: false }],
      ]).get(sourcePath),
    );
    expect(result.html).toContain('src="/markdown-assets/about/assets/my%20image.png?q=1&amp;size=2#view"');
    expect(result.html).toContain('href="/blog/post1/#intro"');
    expect(result.html).toContain('$x$');
    expect(result.html).not.toContain('class="katex"');
    expect(result.html).not.toContain('<script>');
    expect(result.hasMath).toBe(false);
    expect(result.attachments).toEqual(['/content/about/assets/my image.png']);
    expect(renderIntroduction('$x$').hasMath).toBe(false);
  });

  it('tracks only actual asset tokens and deduplicates references', () => {
    const resolve: MarkdownResourceResolver = (sourcePath) => sourcePath === '/content/about/assets/file.pdf'
      ? { url: '/markdown-assets/about/assets/file.pdf', attachment: true }
      : undefined;
    const result = renderResolvedMarkdown(
      '`[Code](assets/unused.pdf)`\n\n[PDF](assets/file.pdf#page=1)\n\n[Again](assets/file.pdf#page=2)',
      '/content/about/introduction.md', resolve,
    );
    expect(result.attachments).toEqual(['/content/about/assets/file.pdf']);
    expect(() => renderResolvedMarkdown('[Private](../config.jsonc)', '/content/about/introduction.md', resolve))
      .toThrow('Unresolved Markdown reference');
    expect(resolveMarkdownResource('/content/config.jsonc')).toBeUndefined();
    expect(resolveMarkdownResource('/content/about/introduction.md')).toBeUndefined();
    expect(resolveMarkdownResource('/content/photography/assets/example.png')).toBeUndefined();
    expect(resolveMarkdownResource('/content/blog/post1/assets/../../../../package.json')).toBeUndefined();
    expect(() => renderArticle('[Private](assets/%2e%2e%2f..%2f..%2fconfig.jsonc)', '/content/blog/post1/README.md'))
      .toThrow('Unresolved Markdown reference');
  });

  it('resolves actual token references through the injected resolver', () => {
    const result = renderResolvedMarkdown('![alt text](<assets/my image.png?size=2#view>)\n\n[PDF](assets/paper.pdf#page=2)', '/content/blog/post1/README.md', (sourcePath) => new Map([
      ['/content/blog/post1/assets/my image.png', { url: '/_astro/image.hash.png', attachment: true }],
      ['/content/blog/post1/assets/paper.pdf', { url: '/_astro/paper.hash.pdf', attachment: true }],
    ]).get(sourcePath), true);
    expect(result.html).toContain('src="/_astro/image.hash.png?size=2#view"');
    expect(result.html).toContain('href="/_astro/paper.hash.pdf#page=2"');
    expect(result.html).not.toContain('file://');
  });

  it('does not modify absolute URLs', () => {
    const input = '![alt](https://example.com/image.png)';
    const result = renderArticle(input, '/content/blog/post1/README.md');
    expect(result.html).toContain('src="https://example.com/image.png"');
  });

  it('does not turn unsafe protocols or raw HTML into executable markup', () => {
    const source = '[bad](javascript:alert%281%29)\n\n![bad](data:text/html,hello)\n\n<img src=x onerror=alert(1)>';
    for (const result of [
      renderArticle(source, '/content/blog/post1/README.md'),
      renderResolvedMarkdown(source, '/content/about/introduction.md', () => undefined),
    ]) {
      expect(result.html).not.toContain('href="javascript:');
      expect(result.html).not.toContain('src="data:text/html');
      expect(result.html).not.toContain('<img src=x');
      expect(result.attachments).toEqual([]);
    }
  });

  it('rewrites article links while preserving external and fragment references', () => {
    const result = renderArticle('[Other](../iDP3/README.md?q=1#part)\n\n[Here](#part)\n\n[External](https://example.com)', '/content/blog/post1/README.md');
    expect(result.html).toContain('href="/blog/iDP3/?q=1#part"');
    expect(result.html).toContain('href="#part"');
    expect(result.html).toContain('href="https://example.com"');
  });

  it('fails for an unresolved local attachment instead of relying on copied public files', () => {
    expect(() => renderArticle('![missing](assets/missing.png)', '/content/blog/post1/README.md'))
      .toThrow('Unresolved Markdown reference');
  });

  it('renders math and detects it from the parsed tokens, but not code', () => {
    const math = renderArticle('Inline $x^2$\n\n$$\nx+y\n$$', '/content/blog/post1/README.md');
    expect(math.hasMath).toBe(true);
    expect(math.html).toContain('class="katex"');
    expect(renderArticle('`$x$`\n\n```tex\n$x$\n```', '/content/blog/post1/README.md').hasMath).toBe(false);
    expect(renderArticle('<script>alert(1)</script>', '/content/blog/post1/README.md').html).not.toContain('<script>');
  });
});

describe('parseMarkdownWithFrontmatter', () => {
  it('extracts title from valid frontmatter', () => {
    const input = `---
title: Hello World
---

# Content here`;

    const result = parseMarkdownWithFrontmatter(input);
    expect(result.title).toBe('Hello World');
    expect(result.content).toBe('# Content here');
  });

  it('returns null title when frontmatter is missing', () => {
    const input = `# Just content
No frontmatter here`;

    const result = parseMarkdownWithFrontmatter(input);
    expect(result.title).toBeNull();
    expect(result.content).toBe('# Just content\nNo frontmatter here');
  });

  it('returns null title when title is empty', () => {
    const input = `---
title: 
---

# Content`;

    const result = parseMarkdownWithFrontmatter(input);
    expect(result.title).toBeNull();
    expect(result.content).toBe('# Content');
  });

  it('returns null title when title field is missing', () => {
    const input = `---
date: 2024-01-01
---

# Content`;

    const result = parseMarkdownWithFrontmatter(input);
    expect(result.title).toBeNull();
    expect(result.content).toBe('# Content');
  });

  it('extracts date from frontmatter as string', () => {
    const input = `---
title: Hello
date: 2024-01-15
---

Content`;

    const result = parseMarkdownWithFrontmatter(input);
    expect(result.date).toBeInstanceOf(Date);
    expect(result.date!.getFullYear()).toBe(2024);
    expect(result.date!.getMonth()).toBe(0);
    expect(result.date!.getDate()).toBe(15);
  });

  it('returns null date when frontmatter has no date', () => {
    const input = `---
title: Hello
---

Content`;

    const result = parseMarkdownWithFrontmatter(input);
    expect(result.date).toBeNull();
  });

  it('returns null date when frontmatter date is invalid', () => {
    const input = `---
title: Hello
date: not-a-date
---

Content`;

    const result = parseMarkdownWithFrontmatter(input);
    expect(result.date).toBeNull();
  });

  it('returns null date when no frontmatter exists', () => {
    const input = `# Just content
No frontmatter here`;

    const result = parseMarkdownWithFrontmatter(input);
    expect(result.date).toBeNull();
  });

  it('data field contains raw frontmatter fields including weight', () => {
    const input = `---
title: Hello World
weight: 5
customField: test-value
---

Content here`;

    const result = parseMarkdownWithFrontmatter(input);
    expect(result.data).toBeDefined();
    expect(result.data.weight).toBe(5);
    expect(result.data.customField).toBe('test-value');
    expect(result.data.title).toBe('Hello World');
  });

  it('data field is empty object when no frontmatter exists', () => {
    const input = `# Just content
No frontmatter here`;

    const result = parseMarkdownWithFrontmatter(input);
    expect(result.data).toBeDefined();
    expect(Object.keys(result.data)).toHaveLength(0);
  });

  it('data field preserves types (number, string, boolean)', () => {
    const input = `---
title: Test Post
weight: 10
published: true
tags:
  - tech
  - code
---

Content`;

    const result = parseMarkdownWithFrontmatter(input);
    expect(result.data.weight).toBe(10);
    expect(result.data.published).toBe(true);
    expect(result.data.tags).toEqual(['tech', 'code']);
    expect(result.data.title).toBe('Test Post');
  });
});

describe('article math detection', () => {
  it('detects inline and block math', () => {
    expect(renderArticle('Inline $x^2$ formula.', '/content/blog/post1/README.md').hasMath).toBe(true);
    expect(renderArticle('$$\\int_0^1 x \\, dx$$', '/content/blog/post1/README.md').hasMath).toBe(true);
  });

  it('ignores dollar-delimited template expressions in code', () => {
    const expression = "pad_before=${eval:'${n_obs_steps}-1'}";

    expect(renderArticle(`\`${expression}\``, '/content/blog/post1/README.md').hasMath).toBe(false);
    expect(renderArticle(`\`\`\`yaml\n${expression}\n\`\`\``, '/content/blog/post1/README.md').hasMath).toBe(false);
  });
});
