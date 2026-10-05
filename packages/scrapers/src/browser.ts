import type { Browser, BrowserContext } from 'playwright';

let _browser: Browser | null = null;

export async function getBrowser(): Promise<Browser> {
  if (!_browser || !(_browser as Browser).isConnected()) {
    // Use Function() to bypass TypeScript's compile-time import()→require() transformation.
    // cloakbrowser is ESM-only; native dynamic import() works from CJS, but tsc compiles
    // await import() to require() when module:"CommonJS", breaking ESM packages.
    type CloakMod = { launch: (opts?: Record<string, unknown>) => Promise<Browser> };
    const { launch } = await (new Function('return import("cloakbrowser")')() as Promise<CloakMod>);
    _browser = await launch({
      headless: true,
      locale: 'pt-BR',
      timezone: 'America/Sao_Paulo',
      humanize: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
    });
  }
  return _browser!;
}

export async function newContext(): Promise<BrowserContext> {
  const browser = await getBrowser();
  return browser.newContext({
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    viewport: { width: 1366, height: 768 },
    extraHTTPHeaders: {
      'Accept-Language': 'pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7',
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
    },
  });
}

export async function closeBrowser(): Promise<void> {
  if (_browser) {
    await (_browser as Browser).close();
    _browser = null;
  }
}
