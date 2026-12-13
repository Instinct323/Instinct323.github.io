declare module 'markdown-it' {
  export interface Token {
    type: string;
    children: Token[] | null;
    attrGet(name: string): string | null;
    attrSet(name: string, value: string): void;
  }

  export interface Options {
    html?: boolean;
    xhtmlOut?: boolean;
    breaks?: boolean;
    linkify?: boolean;
    typographer?: boolean;
    [key: string]: unknown;
  }

  class MarkdownIt {
    options: Options;
    renderer: {
      render(tokens: Token[], options: Options, env: Record<string, unknown>): string;
    };
    constructor(options?: Options);
    parse(markdown: string, env: Record<string, unknown>): Token[];
    render(markdown: string, env?: Record<string, unknown>): string;
    use(plugin: unknown): this;
  }

  export default MarkdownIt;
}
declare module '@mdit/plugin-katex';
