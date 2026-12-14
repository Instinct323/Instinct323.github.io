import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fixture = vi.hoisted(() => ({
  text: 'initial config',
  mtimeMs: 0,
  readSiteConfig: vi.fn(() => ({ metadata: { siteUrl: 'https://example.com' } })),
}));

vi.mock('node:fs', async (importOriginal) => ({
  ...await importOriginal<typeof import('node:fs')>(),
  readFileSync: vi.fn(() => fixture.text),
  statSync: vi.fn(() => ({ mtimeMs: fixture.mtimeMs })),
}));
vi.mock('astro/config', () => ({ defineConfig: (config: unknown) => config }));
vi.mock('@astrojs/sitemap', () => ({ default: () => ({ name: 'sitemap' }) }));
vi.mock('../../src/app/config.ts', () => ({
  readSiteConfig: fixture.readSiteConfig,
  siteConfigPath: '/fixture/config.jsonc',
}));

describe('site configuration reload', () => {
  let plugin: { configureServer: (_server: unknown) => void; closeBundle: () => void };
  let server: {
    middlewares: { use: ReturnType<typeof vi.fn> };
    watcher: { emit: ReturnType<typeof vi.fn> };
    config: { logger: { error: ReturnType<typeof vi.fn> } };
    hot: { send: ReturnType<typeof vi.fn> };
  };

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.resetModules();
    fixture.text = 'initial config';
    fixture.mtimeMs = 0;
    fixture.readSiteConfig.mockReset();
    fixture.readSiteConfig.mockReturnValue({ metadata: { siteUrl: 'https://example.com' } });
    const { default: config } = await import('../../astro.config.mjs');
    plugin = config.vite!.plugins![0] as typeof plugin;
    server = {
      middlewares: { use: vi.fn() },
      watcher: { emit: vi.fn() },
      config: { logger: { error: vi.fn() } },
      hot: { send: vi.fn() },
    };
    plugin.configureServer(server);
    fixture.readSiteConfig.mockClear();
  });

  afterEach(() => {
    plugin.closeBundle();
    vi.useRealTimers();
  });

  it('waits for two quiet seconds, then restarts only once', () => {
    fixture.text = 'updated config';
    fixture.mtimeMs = 1;
    vi.advanceTimersByTime(300);
    vi.advanceTimersByTime(1999);
    expect(server.watcher.emit).not.toHaveBeenCalled();
    expect(fixture.readSiteConfig).not.toHaveBeenCalled();

    vi.advanceTimersByTime(101);
    expect(server.watcher.emit).toHaveBeenCalledExactlyOnceWith('change', '/fixture/config.jsonc');
    expect(fixture.readSiteConfig).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(3000);
    expect(server.watcher.emit).toHaveBeenCalledTimes(1);
  });

  it('rechecks modification time and postpones restart even when another save keeps the same content', () => {
    fixture.text = 'updated config';
    fixture.mtimeMs = 1;
    vi.advanceTimersByTime(2100);
    fixture.mtimeMs = 2;
    vi.advanceTimersByTime(300);
    vi.advanceTimersByTime(1999);
    expect(server.watcher.emit).not.toHaveBeenCalled();

    vi.advanceTimersByTime(101);
    expect(server.watcher.emit).toHaveBeenCalledTimes(1);
  });

  it('postpones restart for further content changes even with the same modification time', () => {
    fixture.text = 'first edit';
    fixture.mtimeMs = 1;
    vi.advanceTimersByTime(2100);
    fixture.text = 'second edit';
    vi.advanceTimersByTime(300);
    vi.advanceTimersByTime(1999);
    expect(server.watcher.emit).not.toHaveBeenCalled();

    vi.advanceTimersByTime(101);
    expect(server.watcher.emit).toHaveBeenCalledTimes(1);
  });

  it('does not restart when edits return to the previous content', () => {
    fixture.text = 'temporary edit';
    fixture.mtimeMs = 1;
    vi.advanceTimersByTime(300);
    fixture.text = 'initial config';
    fixture.mtimeMs = 2;
    vi.advanceTimersByTime(3000);
    expect(server.watcher.emit).not.toHaveBeenCalled();
    expect(fixture.readSiteConfig).not.toHaveBeenCalled();
  });

  it('reports settled invalid configuration once and recovers after a quiet valid edit', () => {
    const error = new Error('invalid config');
    fixture.readSiteConfig.mockImplementation(() => { throw error; });
    fixture.text = 'invalid edit';
    fixture.mtimeMs = 1;
    vi.advanceTimersByTime(2299);
    expect(server.hot.send).not.toHaveBeenCalled();

    vi.advanceTimersByTime(101);
    expect(server.config.logger.error).toHaveBeenCalledExactlyOnceWith(error.message);
    expect(server.hot.send).toHaveBeenCalledTimes(1);
    expect(server.watcher.emit).not.toHaveBeenCalled();
    vi.advanceTimersByTime(3000);
    expect(server.hot.send).toHaveBeenCalledTimes(1);

    fixture.readSiteConfig.mockReturnValue({ metadata: { siteUrl: 'https://example.com' } });
    fixture.text = 'valid edit';
    fixture.mtimeMs = 2;
    vi.advanceTimersByTime(2100);
    expect(server.watcher.emit).not.toHaveBeenCalled();
    vi.advanceTimersByTime(300);
    expect(server.watcher.emit).toHaveBeenCalledTimes(1);
    const next = vi.fn();
    server.middlewares.use.mock.calls[0][0]({}, {}, next);
    expect(next).toHaveBeenCalledWith(undefined);
  });

  it('stops polling when the plugin closes', () => {
    fixture.text = 'pending edit';
    fixture.mtimeMs = 1;
    vi.advanceTimersByTime(300);
    plugin.closeBundle();
    vi.advanceTimersByTime(3000);
    expect(server.watcher.emit).not.toHaveBeenCalled();
    expect(fixture.readSiteConfig).not.toHaveBeenCalled();
  });
});
