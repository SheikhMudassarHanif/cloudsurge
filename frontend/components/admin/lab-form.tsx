import type { LabConfig, LabOptions } from '../../lib/types';

export type FormState = { config: LabConfig; header: string; tests: string; units: string };
type Props = { state: FormState; options: LabOptions; onChange: (state: FormState) => void };

const JSON_FIELDS = [
  ['matchPath', 'Identifying field'], ['matchValue', 'Its value'],
  ['recordsPath', 'List of reports'], ['itemsPath', 'List of results inside a report'],
] as const;

export default function LabForm({ state, options, onChange }: Props) {
  const { config } = state;
  const set = (patch: Partial<LabConfig>) => onChange({ ...state, config: { ...config, ...patch } });
  const column = (field: string, value: string) => set({ columns: { ...config.columns, [field]: value } });
  const header = state.header.split(',').filter(Boolean);

  return (
    <>
      <fieldset>
        <legend>Lab</legend>
        <label>Code<input value={config.code} onChange={(e) => set({ code: e.target.value })} /></label>
        <label>Name<input value={config.name} onChange={(e) => set({ name: e.target.value })} /></label>
        <label>File type
          <select value={config.format} onChange={(e) => set({ format: e.target.value as LabConfig['format'], columns: {} })}>
            <option value="csv">CSV</option>
            <option value="json">JSON</option>
          </select>
        </label>
        <label>Date order
          <select value={config.dateOrder} onChange={(e) => set({ dateOrder: e.target.value as LabConfig['dateOrder'] })}>
            <option value="DMY">Day/Month/Year</option>
            <option value="MDY">Month/Day/Year</option>
            <option value="ISO">Year-Month-Day</option>
          </select>
        </label>
        <label>Glucose is fasting
          <input type="checkbox" checked={config.fastingGlucose} onChange={(e) => set({ fastingGlucose: e.target.checked })} />
        </label>
      </fieldset>

      <fieldset>
        <legend>File layout</legend>
        {config.format === 'csv' ? (
          <label>Header line, exactly as in the file
            <textarea value={state.header} onChange={(e) => onChange({ ...state, header: e.target.value })} />
          </label>
        ) : (
          JSON_FIELDS.map(([key, label]) => (
            <label key={key}>{label}
              <input value={config.json?.[key] ?? ''} onChange={(e) => set({ json: { ...config.json!, [key]: e.target.value } })} />
            </label>
          ))
        )}
      </fieldset>

      <fieldset>
        <legend>Where each field comes from</legend>
        {options.columns.map((field) => (
          <label key={field}>{field}
            {config.format === 'csv' ? (
              <select value={config.columns[field] ?? ''} onChange={(e) => column(field, e.target.value)}>
                <option value="">(none)</option>
                {header.map((h) => <option key={h}>{h}</option>)}
              </select>
            ) : (
              <input value={config.columns[field] ?? ''} onChange={(e) => column(field, e.target.value)} />
            )}
          </label>
        ))}
      </fieldset>

      <fieldset>
        <legend>Extra spellings (one per line)</legend>
        <label>Tests, e.g. Kalium = K
          <textarea value={state.tests} onChange={(e) => onChange({ ...state, tests: e.target.value })} />
        </label>
        <label>Units, e.g. mmol/litre = mmol/l
          <textarea value={state.units} onChange={(e) => onChange({ ...state, units: e.target.value })} />
        </label>
        <p className="note">Supported units: {options.units.join(', ')}</p>
      </fieldset>
    </>
  );
}
