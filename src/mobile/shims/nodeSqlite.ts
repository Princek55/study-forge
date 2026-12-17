export class DatabaseSync {
  // Runtime stub for Vite web/Android bundle; actual runtime DB uses WebSqliteDatabase.
  constructor(_path: string) {
    throw new Error('node:sqlite DatabaseSync is only available in Node/Electron.');
  }
}
