import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { loadConfig } from '../../src/infrastructure/config.js';
import { ErrorLogger } from '../../src/infrastructure/logger.js';

const tempDirs: string[] = [];

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) await rm(dir, { recursive: true, force: true });
  }
});

describe('loadConfig', () => {
  it('applies safe defaults and parses valid overrides', () => {
    const defaults = loadConfig({});
    expect(defaults.port).toBe(4194);
    expect(defaults.host).toBe('127.0.0.1');
    expect(defaults.offlineFixtures).toBe(false);

    const custom = loadConfig({
      PORT: '5000',
      HOST: '0.0.0.0',
      OFFLINE_FIXTURES: 'false',
      LOG_DIR: '/tmp/custom-logs'
    });
    expect(custom.port).toBe(5000);
    expect(custom.host).toBe('0.0.0.0');
    expect(custom.offlineFixtures).toBe(false);
    expect(custom.logDir).toBe('/tmp/custom-logs');

    const invalid = loadConfig({ PORT: '999999', OFFLINE_FIXTURES: 'maybe' });
    expect(invalid.port).toBe(4194);
    expect(invalid.offlineFixtures).toBe(false);
    expect(loadConfig({ OFFLINE_FIXTURES: 'true' }).offlineFixtures).toBe(true);

    const mcpDefaults = loadConfig({});
    expect(mcpDefaults.mcpTimeoutMs).toBe(10_000);
    expect(mcpDefaults.mcpIneTimeoutMs).toBe(35_000);
    expect(mcpDefaults.mcpRateLimitMax).toBe(60);
    expect(mcpDefaults.mcpIneRateLimitMax).toBe(12);
    expect(mcpDefaults.mcpExplorerRateLimitMax).toBe(15);
    expect(mcpDefaults.mcpSocrataBaseUrl).toBe('https://analisi.transparenciacatalunya.cat');

    const mcpCustom = loadConfig({
      MCP_UPSTREAM_ESCOLA_URL: 'http://127.0.0.1:4999/mcp/',
      MCP_UPSTREAM_PULSO_URL: 'ftp://invalid.example',
      MCP_RATE_LIMIT_MAX: '25',
      MCP_INE_RATE_LIMIT_MAX: '5',
      MCP_EXPLORER_RATE_LIMIT_MAX: '9'
    });
    expect(mcpCustom.mcpEscolaUrl).toBe('http://127.0.0.1:4999/mcp');
    expect(mcpCustom.mcpPulsoUrl).toBe('http://127.0.0.1:4180');
    expect(mcpCustom.mcpRateLimitMax).toBe(25);
    expect(mcpCustom.mcpIneRateLimitMax).toBe(5);
    expect(mcpCustom.mcpExplorerRateLimitMax).toBe(9);
  });

  it('keeps Nginx /mcp proxy_read_timeout strictly above default mcpIneTimeoutMs', async () => {
    const defaults = loadConfig({});
    const templatePath = path.resolve(process.cwd(), 'deploy/nginx-mcp-creawebes.conf.template');
    const template = await readFile(templatePath, 'utf8');
    const mcpBlock = template.match(/location\s*=\s*\/mcp\s*\{([\s\S]*?)\}/);
    expect(mcpBlock?.[1]).toBeTruthy();
    const timeoutMatch = mcpBlock?.[1]?.match(/proxy_read_timeout\s+(\d+)s\s*;/);
    expect(timeoutMatch?.[1]).toBeTruthy();
    const nginxTimeoutMs = Number(timeoutMatch?.[1]) * 1000;
    expect(nginxTimeoutMs).toBeGreaterThan(defaults.mcpIneTimeoutMs);
  });
});

describe('ErrorLogger', () => {
  it('writes JSONL logs with redacted secrets and stays fail-safe', async () => {
    const logDir = await mkdtemp(path.join(os.tmpdir(), 'mcp-hub-log-'));
    tempDirs.push(logDir);

    const logger = new ErrorLogger(logDir);
    logger.info('boot', { token: 'secret-value', ok: true });
    logger.warn('slow_upstream', { api_key: 'abc' });
    logger.error('boom', { password: 'pw' });

    await new Promise((resolve) => setTimeout(resolve, 60));
    const content = await readFile(path.join(logDir, 'app.jsonl'), 'utf8');
    expect(content).not.toContain('secret-value');
    expect(content).not.toContain('abc');
    expect(content).not.toContain('pw');
    expect(content).toContain('[REDACTED]');

    const brokenLogger = new ErrorLogger('/dev/null/impossible-dir');
    expect(() => brokenLogger.error('ignored', { dsn: 'hidden' })).not.toThrow();
  });
});
