import dgram from 'node:dgram';

export interface TimeSyncResult {
  offsetMs: number;
  source: 'ntp' | 'http' | 'local';
  rttMs: number;
}

const NTP_EPOCH_OFFSET_SEC = 2208988800; // Seconds between 1900-01-01 and 1970-01-01

/**
 * Queries an NTP server over UDP (port 123) and returns the clock offset in ms.
 * Falls back to HTTPS Date header on Shopee if UDP is blocked, then local clock.
 */
export async function syncTimeOffset(ntpServer = 'pool.ntp.org', timeoutMs = 3000): Promise<TimeSyncResult> {
  try {
    return await queryNtp(ntpServer, timeoutMs);
  } catch {
    try {
      return await queryHttpDate('https://shopee.co.th', timeoutMs);
    } catch {
      return { offsetMs: 0, source: 'local', rttMs: 0 };
    }
  }
}

export function queryNtp(server: string, timeoutMs = 3000): Promise<TimeSyncResult> {
  return new Promise((resolve, reject) => {
    const client = dgram.createSocket('udp4');
    const packet = Buffer.alloc(48);
    packet[0] = 0x1b; // LI=0, VN=3, Mode=3 (client)

    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        client.close();
        reject(new Error(`NTP timeout after ${timeoutMs}ms`));
      }
    }, timeoutMs);

    const t1 = Date.now();
    client.on('error', (err) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        client.close();
        reject(err);
      }
    });

    client.on('message', (msg) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      const t4 = Date.now();
      client.close();

      if (msg.length < 48) {
        reject(new Error('Invalid NTP response length'));
        return;
      }

      // Transmit Timestamp (bytes 40..47)
      const secs = msg.readUInt32BE(40) - NTP_EPOCH_OFFSET_SEC;
      const frac = msg.readUInt32BE(44);
      const serverTxMs = secs * 1000 + Math.round((frac / 0x100000000) * 1000);
      const rttMs = t4 - t1;
      const estimatedServerNow = serverTxMs + Math.round(rttMs / 2);
      const offsetMs = estimatedServerNow - t4;

      resolve({ offsetMs, source: 'ntp', rttMs });
    });

    client.send(packet, 0, packet.length, 123, server, (err) => {
      if (err && !settled) {
        settled = true;
        clearTimeout(timer);
        client.close();
        reject(err);
      }
    });
  });
}

async function queryHttpDate(url: string, timeoutMs: number): Promise<TimeSyncResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const t1 = Date.now();
  try {
    const res = await fetch(url, { method: 'HEAD', signal: controller.signal });
    const t4 = Date.now();
    const dateHdr = res.headers.get('date');
    if (!dateHdr) throw new Error('No Date header');
    const serverMs = Date.parse(dateHdr);
    if (Number.isNaN(serverMs)) throw new Error('Invalid Date header');
    const rttMs = t4 - t1;
    const offsetMs = serverMs + Math.round(rttMs / 2) - t4;
    return { offsetMs, source: 'http', rttMs };
  } finally {
    clearTimeout(timer);
  }
}

export function getSyncedNowMs(offsetMs: number): number {
  return Date.now() + offsetMs;
}
