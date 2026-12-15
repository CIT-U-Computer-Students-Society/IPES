// @vitest-environment node
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { contentSecurityPolicy, securityPolicy } from '../../../config/security';
import viteConfig from '../../../vite.config';

describe('production frontend CSP', () => {
  it('blocks inline JavaScript, eval, embedded objects and base URL injection', () => {
    const policy = contentSecurityPolicy();
    const scripts = policy.split('; ').find(directive => directive.startsWith('script-src '));
    expect(scripts).toBe("script-src 'self' 'wasm-unsafe-eval'");
    expect(policy).toContain("script-src-attr 'none'");
    expect(policy).toContain("object-src 'none'");
    expect(policy).toContain("base-uri 'none'");
    expect(policy).toContain("connect-src 'self'");
  });

  it('allows only the configured API origin for remote connections', () => {
    expect(contentSecurityPolicy('https://api.example.com/api')).toContain("connect-src 'self' https://api.example.com;");
    expect(() => contentSecurityPolicy('javascript:alert(1)')).toThrow();
  });

  it('places the policy before resources in every built HTML entry', () => {
    const plugin = securityPolicy();
    expect(plugin.apply).toBe('build');
    const hook = plugin.transformIndexHtml as { handler: () => object[] };
    expect(hook.handler()).toEqual([expect.objectContaining({
      tag: 'meta', injectTo: 'head-prepend',
      attrs: expect.objectContaining({ 'http-equiv': 'Content-Security-Policy' }),
    })]);
  });

  it('resolves the bundled Lottie WASM from dotlottie-react’s own dotlottie-web dependency', () => {
    const config = typeof viteConfig === 'function'
      ? viteConfig({ command: 'build', mode: 'production' })
      : viteConfig;
    const aliases = Array.isArray(config.resolve?.alias) ? config.resolve.alias : [];
    const wasmAlias = aliases.find(
      (entry) => entry.find instanceof RegExp && entry.find.test('@lottiefiles/dotlottie-web/dotlottie-player.wasm?url'),
    );
    expect(wasmAlias).toBeDefined();

    const require = createRequire(import.meta.url);
    const dotlottieReactRequire = createRequire(require.resolve('@lottiefiles/dotlottie-react'));
    const expectedWasmPath = dotlottieReactRequire
      .resolve('@lottiefiles/dotlottie-web/dotlottie-player.wasm')
      .replace(/\\/g, '/');

    const resolvedUrl = '@lottiefiles/dotlottie-web/dotlottie-player.wasm?url'.replace(
      wasmAlias!.find as RegExp,
      wasmAlias!.replacement,
    );
    expect(resolvedUrl).toBe(`${expectedWasmPath}?url`);
    expect(existsSync(expectedWasmPath)).toBe(true);

    const pkg = JSON.parse(readFileSync(path.resolve(import.meta.dirname, '../../../package.json'), 'utf8'));
    expect(pkg.dependencies['@lottiefiles/dotlottie-web']).toBeUndefined();
  });
});
