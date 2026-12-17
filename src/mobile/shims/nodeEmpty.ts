export function existsSync(): boolean {
  return false;
}
export function mkdirSync(): void {}
export function readFileSync(): string {
  return '';
}
export function writeFileSync(): void {}
export function readdirSync(): string[] {
  return [];
}
export function dirname(p: string): string {
  return p;
}
export function join(...parts: string[]): string {
  return parts.join('/');
}
export function resolve(...parts: string[]): string {
  return parts.join('/');
}
export default {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  readdirSync,
  dirname,
  join,
  resolve,
};
