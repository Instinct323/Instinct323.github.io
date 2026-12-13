import type { APIRoute } from 'astro';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { siteConfig } from '~/data/site';
import { MUSIC_VORBIS_MIME_TYPE } from '~/core/config/music';

export function getStaticPaths() {
  return [{
    params: { file: siteConfig.music },
    props: { fileName: siteConfig.music },
  }];
}

export const GET: APIRoute = async ({ props }) => {
  const bytes = await readFile(resolve('content/music', props.fileName));
  return new Response(new Uint8Array(bytes), {
    headers: { 'Content-Type': MUSIC_VORBIS_MIME_TYPE },
  });
};
