import { expect, test } from '@playwright/test';

test.describe('MCP CREAWEBES Hub E2E', () => {
  test('renders numbered editorial rows, examples, and LIVE badges without console/CSP errors', async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect(page.locator('#poker-grid .hub-card')).toHaveCount(4);
    await expect(page.locator('#engineering-grid .hub-card')).toHaveCount(2);
    await expect(page.locator('.card-example')).toHaveCount(6);
    await expect(page.locator('#ecosystem-status')).toContainText('5/5');
    await expect(page.locator('#poker-grid .card-badge.is-live')).toHaveCount(4);
    await expect(page.locator('#engineering-grid .card-badge.is-live')).toHaveCount(1);
    await expect(page.locator('footer a[href="https://www.creawebes.com/"]')).toBeVisible();
    await expect(page.locator('footer a[href="https://mcp.creawebes.com/"]')).toBeVisible();
    expect(consoleErrors).toEqual([]);
  });

  test('updates generated MCP JSON in unified and individual modes', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('#btn-mode-unified')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#mcp-config-output')).toContainText('https://mcp.creawebes.com/mcp');
    await expect(page.locator('#mcp-config-output')).toContainText('mcpServers');
    await expect(page.locator('#chk-radar-escola-cat')).toBeHidden();

    await page.locator('#chk-itv-calidad').check();
    await expect(page.locator('#mcp-config-output')).toContainText('itv-calidad');

    await page.locator('#btn-mode-individual').click();
    await expect(page.locator('#chk-radar-escola-cat')).toBeVisible();
    await expect(page.locator('#mcp-config-output')).toContainText('radar-escola-cat');

    await page.locator('#chk-radar-escola-cat').uncheck();
    await expect(page.locator('#mcp-config-output')).not.toContainText('radar-escola-cat');

    await page.locator('#client-format').selectOption('vscode');
    const jsonText = await page.locator('#mcp-config-output').innerText();
    const parsed = JSON.parse(jsonText) as { servers: Record<string, { type: string }> };
    expect(parsed.servers['radar-vivienda-bcn']?.type).toBe('http');
    expect(parsed.servers['itv-calidad']?.type).toBe('stdio');
  });

  test('serves unified Meta-MCP gateway over POST /mcp', async ({ request }) => {
    const init = await request.post('/mcp', {
      data: { jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }
    });
    expect(init.status()).toBe(200);
    expect(init.headers()['access-control-allow-origin']).toBe('*');

    const list = await request.post('/mcp', {
      data: { jsonrpc: '2.0', id: 2, method: 'tools/list' }
    });
    expect(list.status()).toBe(200);
    const listBody = (await list.json()) as { result: { tools: Array<{ name: string }> } };
    expect(listBody.result.tools).toHaveLength(17);

    const call = await request.post('/mcp', {
      data: {
        jsonrpc: '2.0',
        id: 3,
        method: 'tools/call',
        params: { name: 'analizar_zona_catalunya', arguments: { direccion: 'Carrer de Balmes 100' } }
      }
    });
    expect(call.status()).toBe(200);
    const callBody = (await call.json()) as { result: { isError: boolean } };
    expect(callBody.result.isError).toBe(false);

    const listSeries = await request.post('/mcp', {
      data: {
        jsonrpc: '2.0',
        id: 4,
        method: 'tools/call',
        params: { name: 'listar_series_catalunya', arguments: {} }
      }
    });
    expect(listSeries.status()).toBe(200);
    const listSeriesBody = (await listSeries.json()) as {
      result: { isError: boolean; structuredContent: { total: number } };
    };
    expect(listSeriesBody.result.isError).toBe(false);
    expect(listSeriesBody.result.structuredContent.total).toBe(8);

    const querySeries = await request.post('/mcp', {
      data: {
        jsonrpc: '2.0',
        id: 5,
        method: 'tools/call',
        params: {
          name: 'consultar_serie_catalunya',
          arguments: { serie_id: 'incasol_lloguer_municipis', limit: 2 }
        }
      }
    });
    expect(querySeries.status()).toBe(200);
    const queryBody = (await querySeries.json()) as {
      result: { isError: boolean; structuredContent: { rowCount: number } };
    };
    expect(queryBody.result.isError).toBe(false);
    expect(queryBody.result.structuredContent.rowCount).toBe(2);
  });

  test('switches ES/EN/CA language and light/dark theme', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'es');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

    await page.locator('#btn-lang-en').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('#hero-title')).toContainText('Public data from Spain and Catalonia');

    await expect(page.locator('#btn-lang-ca')).toHaveText('CAT');
    await page.locator('#btn-lang-ca').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'ca');
    await expect(page.locator('#hero-title')).toContainText('Dades públiques d’Espanya i Catalunya');

    await page.locator('#btn-theme').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  });

  test('serves llms.txt, catalog.json, and returns 404 on unknown routes', async ({ request }) => {
    const llms = await request.get('/llms.txt');
    expect(llms.status()).toBe(200);
    expect(await llms.text()).toContain('CREAWEBES MCP Hub');

    const catalog = await request.get('/data/catalog.json');
    expect(catalog.status()).toBe(200);

    const missing = await request.get('/ruta-inexistente');
    expect(missing.status()).toBe(404);
  });

  test('opens accessible private feedback modal, submits message, and closes via Escape without CSP errors', async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto('/');
    await page.locator('#cw-feedback-trigger').click();
    await expect(page.locator('#cw-feedback-modal')).toBeVisible();
    await page.locator('#cw-fb-type').selectOption('sugerencia');
    await page.locator('#cw-fb-message').fill('Sería muy útil añadir el ejemplo para Claude Desktop.');
    await page.locator('#cw-feedback-submit').click();
    await expect(page.locator('#cw-fb-status')).toContainText('Recibido en el buzón privado');

    await page.keyboard.press('Escape');
    await expect(page.locator('#cw-feedback-modal')).toBeHidden();
    expect(consoleErrors).toEqual([]);
  });

  test('navigates to trilingual /legal.html without CSP errors or mobile overflow', async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto('/');
    await page.locator('footer a[href="/legal.html"]').click();
    await expect(page).toHaveURL(/\/legal\.html$/);
    await expect(page.locator('#legal-title')).toContainText('Aviso legal');

    await page.locator('#btn-lang-en').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('#legal-title')).toContainText('Legal notice');

    await page.locator('#btn-lang-ca').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'ca');
    await expect(page.locator('#legal-title')).toContainText('Avís legal');

    await page.locator('#btn-theme').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

    await page.setViewportSize({ width: 375, height: 812 });
    const hasOverflow = await page.evaluate<boolean>(
      'document.documentElement.scrollWidth > window.innerWidth'
    );
    expect(hasOverflow).toBe(false);
    expect(consoleErrors).toEqual([]);
  });

  test('renders catalog normally when localStorage throws SecurityError', async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    await page.addInitScript(`
      Object.defineProperty(window, 'localStorage', {
        get() { throw new DOMException('Blocked', 'SecurityError'); }
      });
    `);
    await page.goto('/');
    await expect(page.locator('#poker-grid .hub-card')).toHaveCount(4);
    await expect(page.locator('#engineering-grid .hub-card')).toHaveCount(2);
    await expect(page.locator('#mcp-config-output')).toContainText('https://mcp.creawebes.com/mcp');
    expect(consoleErrors).toEqual([]);
  });

  test('traps Tab and Shift+Tab focus inside #cw-feedback-modal', async ({ page }) => {
    await page.goto('/');
    await page.locator('#cw-feedback-trigger').click();
    await expect(page.locator('#cw-feedback-modal')).toBeVisible();

    for (let i = 0; i < 8; i += 1) {
      await page.keyboard.press('Tab');
      const inside = await page.evaluate<boolean>(
        'document.getElementById("cw-feedback-modal").contains(document.activeElement)'
      );
      expect(inside).toBe(true);
    }

    for (let i = 0; i < 2; i += 1) {
      await page.keyboard.press('Shift+Tab');
      const inside = await page.evaluate<boolean>(
        'document.getElementById("cw-feedback-modal").contains(document.activeElement)'
      );
      expect(inside).toBe(true);
    }
  });
});
