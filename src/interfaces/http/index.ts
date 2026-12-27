import path from 'node:path';
import { loadConfig } from '../../infrastructure/config.js';
import { ErrorLogger } from '../../infrastructure/logger.js';
import { createHttpServer } from './server.js';

const config = loadConfig();
const logger = new ErrorLogger(config.logDir, config.sentryDsn);
const publicDir = path.resolve(process.cwd(), 'public');
const server = createHttpServer({ config, logger, publicDir });

process.on('unhandledRejection', (reason: unknown) => {
  logger.error('unhandled_rejection', { error: reason instanceof Error ? reason.message : String(reason) });
});

server.on('error', (err: NodeJS.ErrnoException) => {
  logger.error('server_listen_error', { code: err.code ?? 'unknown', error: err.message });
  process.exit(1);
});

server.listen(config.port, config.host, () => {
  const mode = config.offlineFixtures ? 'fixtures' : 'live';
  console.log(`mcp-creawebes listening on http://${config.host}:${config.port} (mode=${mode})`);
});
