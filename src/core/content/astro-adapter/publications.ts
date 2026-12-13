// The publication loader validates each JSON value before use.
export const PUBLICATION_MODULES = import.meta.glob<unknown>(
  '../../../../content/about/publication/*.json',
  { eager: true, import: 'default' }
);
