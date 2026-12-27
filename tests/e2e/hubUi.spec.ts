import { expect, test } from '@playwright/test';

test.describe('MCP CREAWEBES Hub E2E', () => {
  test('renders poker and engineering cards with LIVE badges and zero console/CSP errors', async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto('/');
    await expect(page.locator('#poker-grid .hub-card')).toHaveCount(4);
    await expect(page.locator('#engineering-grid .hub-card')).toHaveCount(2);
    await expect(page.locator('#ecosystem-status')).toContainText('5/5');
    await expect(page.locator('#poker-grid .card-badge.is-live')).toHaveCount(4);
    await expect(page.locator('#engineering-grid .card-badge.is-live')).toHaveCount(1);
    expect(consoleErrors).toEqual([]);
  });

  test('updates generated MCP JSON dynamically when toggling checkboxes and format', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('#mcp-config-output')).toContainText('radar-escola-cat');
    await expect(page.locator('#mcp-config-output')).toContainText('mcpServers');

    await page.locator('#chk-radar-escola-cat').uncheck();
    await expect(page.locator('#mcp-config-output')).not.toContainText('radar-escola-cat');

    await page.locator('#chk-itv-calidad').check();
    await page.locator('#client-format').selectOption('vscode');
    const jsonText = await page.locator('#mcp-config-output').innerText();
    const parsed = JSON.parse(jsonText) as { servers: Record<string, { type: string }> };
    expect(parsed.servers['radar-vivienda-bcn']?.type).toBe('http');
    expect(parsed.servers['itv-calidad']?.type).toBe('stdio');
  });

  test('switches ES/EN/CA language and dark/light theme', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'es');

    await page.locator('#btn-lang-en').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('#hero-title')).toContainText('CREAWEBES Open MCP Menu');

    await page.locator('#btn-lang-ca').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'ca');
    await expect(page.locator('#hero-title')).toContainText('La carta dels MCPs oberts');

    await page.locator('#btn-theme').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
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
});
