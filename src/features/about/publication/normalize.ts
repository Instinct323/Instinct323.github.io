import type { Publication } from '~/features/about/publication/types';
import { getDateTime } from '~/shared/content/normalize';
import { assertFiniteNumber, assertObject, assertString } from '~/shared/validation';

interface RawPublication {
  title?: unknown;
  abstract?: unknown;
  authors?: unknown;
  date?: unknown;
  source?: unknown;
  links?: unknown;
  video?: unknown;
  weight?: unknown;
}

function normalizeOptionalString(value: unknown, key: string): string | undefined {
  return value === undefined ? undefined : assertString(value, key);
}

function assertAuthors(value: unknown, filePath: string): string[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new Error(`Invalid publication field "authors" in ${filePath}`);
  }

  return value.map((author, index) =>
    assertString(author, `publication field "authors" in ${filePath}[${index}]`),
  );
}

function normalizePublicationLinks(raw: RawPublication, filePath: string): Record<string, string> | undefined {
  if (raw.links === undefined) return undefined;
  const links = Object.entries(assertObject(raw.links, `publication links in ${filePath}`))
    .map(([name, href]) => [
      assertString(name, `publication link name in ${filePath}`),
      assertString(href, `publication link "${name}" in ${filePath}`),
    ]);

  if (links.length === 0) {
    return undefined;
  }

  return Object.fromEntries(links);
}

/**
 * Normalizes raw publication data into a validated `Publication` object.
 *
 * @throws {Error} When required fields are missing or supplied fields are invalid.
 */
export function normalizePublication(rawValue: unknown, filePath: string): Publication {
  const raw = assertObject<RawPublication>(rawValue, 'publication content');
  const title = assertString(raw.title, 'title');
  const date = assertString(raw.date, 'date');
  if (getDateTime(date) === null) throw new Error(`Invalid publication date in ${filePath}`);

  const publication: Publication = {
    title,
    date,
    authors: assertAuthors(raw.authors, filePath),
    abstract: normalizeOptionalString(raw.abstract, `publication abstract in ${filePath}`),
    source: normalizeOptionalString(raw.source, `publication source in ${filePath}`),
    video: normalizeOptionalString(raw.video, `publication video in ${filePath}`),
    links: normalizePublicationLinks(raw, filePath),
  };

  if (raw.weight !== undefined) {
    publication.weight = assertFiniteNumber(raw.weight, 'weight');
  }

  return publication;
}
