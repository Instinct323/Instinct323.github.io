/**
 * Shared markdown-it options for article and About rendering.
 */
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

