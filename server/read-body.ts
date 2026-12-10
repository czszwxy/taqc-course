import type { IncomingMessage } from 'node:http';

/**
 * Reads a request body of at most `maxBytes`. A bigger body resolves to null as soon as it passes the limit (the rest
 * is drained, never kept in memory), so a huge POST cannot fill the dev server's memory. A broken connection rejects:
 * callers must catch it, or Node ends the whole dev server on the unhandled rejection (audit 2026-12-11).
 */
export function readBody(req: IncomingMessage, maxBytes: number): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    const read = { bytes: 0 };
    const onData = (chunk: Buffer): void => {
      read.bytes += chunk.length;
      if (read.bytes <= maxBytes) {
        chunks.push(chunk);
        return;
      }
      req.off('data', onData);
      req.resume();
      resolve(null);
    };
    req.on('data', onData);
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}
