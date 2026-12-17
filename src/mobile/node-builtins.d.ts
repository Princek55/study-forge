declare module 'node:sqlite' {
  export interface RunResult {
    lastInsertRowid: number | bigint;
    changes: number | bigint;
  }
  export interface StatementSync {
    run(...params: unknown[]): RunResult;
    get(...params: unknown[]): unknown;
    all(...params: unknown[]): unknown[];
  }
  export class DatabaseSync {
    constructor(path: string);
    exec(sql: string): void;
    prepare(sql: string): StatementSync;
    close(): void;
  }
}

declare module 'node:fs' {
  export function existsSync(path: string): boolean;
  export function mkdirSync(path: string, options?: unknown): void;
  export function readFileSync(path: string, encoding: string): string;
  export function writeFileSync(path: string, data: string, options?: unknown): void;
  export function readdirSync(path: string): string[];
  const fsDefault: {
    existsSync: typeof existsSync;
    mkdirSync: typeof mkdirSync;
    readFileSync: typeof readFileSync;
    writeFileSync: typeof writeFileSync;
    readdirSync: typeof readdirSync;
  };
  export default fsDefault;
}

declare module 'node:path' {
  export function dirname(p: string): string;
  export function join(...paths: string[]): string;
  export function resolve(...paths: string[]): string;
  const pathDefault: {
    dirname: typeof dirname;
    join: typeof join;
    resolve: typeof resolve;
  };
  export default pathDefault;
}

declare module 'electron' {
  export const safeStorage: {
    isEncryptionAvailable(): boolean;
    encryptString(plainText: string): { toString(encoding: string): string };
    decryptString(buffer: Uint8Array): string;
  };
}

declare module 'sql.js/dist/sql-wasm-browser.wasm?url' {
  const url: string;
  export default url;
}

declare module '*.sql?raw' {
  const sql: string;
  export default sql;
}
