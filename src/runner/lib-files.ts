/** TypeScript standard library files we ship to the in-browser compiler (ES2022 chain, no DOM). */
export function isNeededLibFile(fileName: string): boolean {
  if (fileName.includes('.full.')) return false;
  /*
   * The ES library chain: matches "lib.es2022.d.ts", "lib.es2020.string.d.ts" and "lib.decorators.d.ts",
   * rejects "lib.dom.d.ts" and "lib.webworker.d.ts".
   * https://regex101.com/?regex=%5Elib%5C.(es5%7Ces20%5Cd%5Cd(%5C.%5Ba-z0-9%5D%2B)*%7Cdecorators(%5C.legacy)%3F)%5C.d%5C.ts%24&flags=i
   */
  return /^lib\.(es5|es20\d\d(\.[a-z0-9]+)*|decorators(\.legacy)?)\.d\.ts$/i.test(fileName);
}

export const DEFAULT_LIB = 'lib.es2022.d.ts';

/** Browser types for the scripts of web page tasks (module 51+): a separate, lazily loaded set — lib.dom is ~1.4 MB. */
export const DOM_LIBS = ['lib.dom.d.ts', 'lib.dom.iterable.d.ts'] as const;
