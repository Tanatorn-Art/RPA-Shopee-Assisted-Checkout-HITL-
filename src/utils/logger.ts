import fs from 'node:fs';
import path from 'node:path';
import type { Page } from 'playwright';
import type { ErrorCode, FsmState } from '../types/index.js';

export interface LogEntry {
  timestamp: string;
  epochMs: number;
  level: 'INFO' | 'WARN' | 'ERROR';
  state?: FsmState;
  code?: ErrorCode;
  message: string;
  meta?: Record<string, unknown>;
}

export class Logger {
  private readonly logsDir: string;
  private readonly logFilePath: string;

  constructor(logsDir = path.resolve(process.cwd(), 'logs')) {
    this.logsDir = logsDir;
    fs.mkdirSync(this.logsDir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    this.logFilePath = path.join(this.logsDir, `run-${stamp}.jsonl`);
  }

  log(
    level: LogEntry['level'],
    message: string,
    extra?: { state?: FsmState; code?: ErrorCode; meta?: Record<string, unknown> }
  ): void {
    const now = new Date();
    const entry: LogEntry = {
      timestamp: now.toISOString(),
      epochMs: now.getTime(),
      level,
      ...(extra?.state ? { state: extra.state } : {}),
      ...(extra?.code ? { code: extra.code } : {}),
      message,
      ...(extra?.meta ? { meta: extra.meta } : {}),
    };

    fs.appendFileSync(this.logFilePath, JSON.stringify(entry) + '\n', 'utf-8');

    const stateTag = extra?.state ? `[${extra.state}] ` : '';
    const codeTag = extra?.code ? `(${extra.code}) ` : '';
    const line = `${entry.timestamp} ${level} ${stateTag}${codeTag}${message}`;
    if (level === 'ERROR') {
      console.error(line);
    } else if (level === 'WARN') {
      console.warn(line);
    } else {
      console.log(line);
    }
  }

  info(message: string, state?: FsmState, meta?: Record<string, unknown>): void {
    this.log('INFO', message, { state, meta });
  }

  warn(message: string, state?: FsmState, code?: ErrorCode, meta?: Record<string, unknown>): void {
    this.log('WARN', message, { state, code, meta });
  }

  error(message: string, state?: FsmState, code?: ErrorCode, meta?: Record<string, unknown>): void {
    this.log('ERROR', message, { state, code, meta });
  }

  async captureScreenshot(page: Page, label: string): Promise<string | null> {
    try {
      const safeLabel = label.replace(/[^a-zA-Z0-9_-]/g, '_');
      const filePath = path.join(this.logsDir, `${Date.now()}-${safeLabel}.png`);
      await page.screenshot({ path: filePath, fullPage: false });
      this.info(`Saved screenshot: ${filePath}`);
      return filePath;
    } catch {
      return null;
    }
  }
}
