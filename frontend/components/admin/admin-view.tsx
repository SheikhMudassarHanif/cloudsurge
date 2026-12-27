'use client';
import { useCallback, useEffect, useState } from 'react';
import { api } from '../../lib/api';
import { ukDateTime } from '../../lib/format';
import type { LabConfig, LabOptions, LabVersion, Preview, Run } from '../../lib/types';
import { EMPTY_LAB, fromLines, readHeader, toLines } from './draft';
import LabForm, { FormState } from './lab-form';
import PreviewResult from './preview-result';
import ReferenceRanges from './reference-ranges';

const toForm = (config: LabConfig): FormState => ({
  config: { ...EMPTY_LAB, ...config },
  header: config.csvHeader?.join(',') ?? '',
  tests: toLines(config.testAliases),
  units: toLines(config.unitAliases),
});

export default function AdminView({ run }: { run: Run }) {
  const [labs, setLabs] = useState<LabVersion[]>([]);
  const [options, setOptions] = useState<LabOptions | null>(null);
  const [history, setHistory] = useState<LabVersion[]>([]);
  const [form, setForm] = useState(toForm(EMPTY_LAB));
  const [sample, setSample] = useState<File | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    setLabs(await api<LabVersion[]>('/labs'));
    setOptions(await api<LabOptions>('/labs/options'));
  }, []);
  useEffect(() => { void run(load); }, [run, load]);

  // any edit makes the last test result stale
  const edit = (next: FormState) => { setForm(next); setPreview(null); setMessage(''); };

  const open = (config: LabConfig) => {
    edit(toForm(config));
    void run(async () => setHistory(config.code ? await api<LabVersion[]>(`/labs/${config.code}/versions`) : []));
  };

  const chooseSample = async (file: File | null) => {
    setSample(file);
    setPreview(null);
    if (file && form.config.format === 'csv' && !form.header) edit({ ...form, header: (await readHeader(file)).join(',') });
  };

  const body = () => {
    const data = new FormData();
    data.set('file', sample!);
    data.set('config', JSON.stringify({
      ...form.config,
      csvHeader: form.header.trim().split(','),
      testAliases: fromLines(form.tests),
      unitAliases: fromLines(form.units),
    }));
    return data;
  };

  const test = () => run(async () => setPreview(await api<Preview>('/labs/preview', body())));
  const publish = () => run(async () => {
    const saved = await api<{ code: string; version: number }>('/labs', body());
    setMessage(`Published ${saved.code} version ${saved.version}. It applies to new uploads only.`);
    setHistory(await api<LabVersion[]>(`/labs/${saved.code}/versions`));
    await load();
  });

  if (!options) return <p>Loading…</p>;

  return (
    <>
      <h2>Labs</h2>
      <p className="labs">
        {labs.map((l) => <button key={l.config.code} onClick={() => open(l.config)}>{l.config.name} (v{l.version})</button>)}
        <button onClick={() => open(EMPTY_LAB)}>+ New lab</button>
      </p>
      {history.length > 0 && (
        <ul>
          {history.map((v) => (
            <li key={v.version}>
              v{v.version} by {v.publishedBy}, {ukDateTime(v.publishedAt!)} <button onClick={() => open(v.config)}>Load</button>
            </li>
          ))}
        </ul>
      )}

      <LabForm state={form} options={options} onChange={edit} />

      <fieldset>
        <legend>Test, then publish</legend>
        <input type="file" accept=".csv,.json" onChange={(e) => void chooseSample(e.target.files?.[0] ?? null)} />
        <button onClick={test} disabled={!sample}>Test with sample</button>
        <button className="primary" onClick={publish} disabled={!preview?.imported}>Publish</button>
      </fieldset>
      <p role="status"><strong>{message}</strong></p>

      {preview && <PreviewResult preview={preview} />}
      <ReferenceRanges tests={options.tests} />
    </>
  );
}
