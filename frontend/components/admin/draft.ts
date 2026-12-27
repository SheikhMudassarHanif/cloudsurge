import type { LabConfig } from '../../lib/types';

export const EMPTY_LAB: LabConfig = {
  code: '', name: '', format: 'csv', dateOrder: 'DMY', fastingGlucose: false, columns: {}, csvHeader: [],
  json: { matchPath: '', matchValue: '', recordsPath: '', itemsPath: '' }, testAliases: {}, unitAliases: {},
};

/** "their name = our value", one per line. */
export const toLines = (map: Record<string, string>) => Object.entries(map).map(([k, v]) => `${k} = ${v}`).join('\n');
export const fromLines = (lines: string) =>
  Object.fromEntries(
    lines.split('\n').filter((l) => l.trim()).map((l) => {
      const [name, value = ''] = l.split('=');
      return [name.trim(), value.trim()];
    }),
  );
/** Column names from the first line of a CSV sample, to save typing. */
export const readHeader = async (file: File) =>
  (await file.text()).replace(/^\uFEFF/, '').split(/\r?\n/)[0].split(',').map((h) => h.replace(/^"|"$/g, ''));
