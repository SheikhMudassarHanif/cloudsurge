export const ukDate = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/');
export const ukDateTime = (iso: string) => new Date(iso).toLocaleString('en-GB');
