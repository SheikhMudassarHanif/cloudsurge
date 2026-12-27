// All patients and values here are invented for testing.
import { strict as assert } from 'node:assert';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../src/app.module';
import { parseDate, parseValue } from '../src/domain/validation/fields';
import { flagResult, flagValue } from '../src/domain/validation/flagging';
import { REFERENCE } from '../src/domain/validation/reference';
import { SEED_USERS } from '../src/core/seed';

const A_HEAD = 'result_id,nhs_number,patient_name,date_of_birth,test_code,test_name,result,unit,collected_date';
const C_HEAD = 'Accession No,Patient,DOB,NHS No,Analyte,Value,Units,Collected';
const NHS = '9000000009';
const a = (id: string, value: string, o: { unit?: string; dob?: string; nhs?: string } = {}) =>
  `${id},${o.nhs ?? NHS},Test Person,${o.dob ?? '05/04/1980'},K,Potassium,${value},${o.unit ?? 'mmol/L'},01/12/2025`;

describe('flags and parsing', () => {
  const k = REFERENCE.get('K')!;

  it('treats normal limits as inclusive-normal and critical limits as inclusive-critical', () => {
    assert.deepEqual([2.5, 2.6, 3.5, 5.3, 5.4, 6.5].map((v) => flagValue(v, k)),
      ['critical', 'abnormal', 'normal', 'normal', 'abnormal', 'critical']);
  });

  it('flags "<" and ">" results only when the answer is certain', () => {
    assert.equal(flagResult(300, '>', REFERENCE.get('CRP')!), 'critical');
    assert.equal(flagResult(0.1, '<', REFERENCE.get('TSH')!), 'abnormal');
    assert.equal(flagResult(5, '>', k), null); // could be abnormal or critical
  });

  it('reads dates in the lab\'s own order and rejects impossible ones', () => {
    assert.equal(parseDate('03/12/1948', 'DMY'), '1948-12-03');
    assert.equal(parseDate('03/12/1948', 'MDY'), '1948-03-12');
    assert.equal(parseDate('31/11/2026', 'DMY'), null);
    assert.equal(parseValue('1,250')!.value, 1250);
    assert.equal(parseValue('1,25'), null); // could be a decimal comma
    assert.equal(parseValue('PENDING'), null);
  });
});

describe('the running API', () => {
  let base = '';
  let t: Awaited<ReturnType<typeof createApp>>;
  let doctor = '';
  let lab = '';

  const call = (path: string, cookie = '', body?: unknown, method = body ? 'POST' : 'GET') =>
    fetch(base + path, {
      method,
      headers: { cookie, 'x-requested-with': 'lab-portal', ...(body && !(body instanceof FormData) ? { 'content-type': 'application/json' } : {}) },
      body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
    });
  const upload = async (content: string, cookie = lab) => {
    const form = new FormData();
    form.set('file', new Blob([content]), 'test.csv');
    const res = await call('/imports', cookie, form);
    return { status: res.status, body: await res.json() };
  };
  const signIn = async (role: string) => {
    const u = SEED_USERS.find((x) => x.role === role)!;
    const res = await call('/auth/login', '', { username: u.username, password: u.password });
    return res.headers.get('set-cookie')!.split(';')[0];
  };
  const results = async () => (await call('/results/search', doctor, {})).json() as Promise<any[]>;
  const held = async () => (await call('/held-results', doctor)).json() as Promise<any[]>;

  before(async () => {
    t = await createApp(':memory:');
    await t.app.listen(0, '127.0.0.1');
    base = await t.app.getUrl();
    doctor = await signIn('DOCTOR');
    lab = await signIn('LAB_STAFF');
  });
  after(() => t.app.close());

  it('keeps each role to its own tasks', async () => {
    assert.equal((await call('/results/search', '', {})).status, 401);
    assert.equal((await call('/results/search', lab, {})).status, 403);
    assert.equal((await call('/audit', lab)).status, 403);
    assert.equal((await upload(A_HEAD, doctor)).status, 403);
    assert.equal((await call('/imports/review-list', doctor)).status, 403);
  });

  it('accounts for every row, and holds anything unsafe', async () => {
    const file = [A_HEAD,
      a('T1', '4.0'), a('T1', '4.0'),              // exact duplicate
      a('T2', '4.1'), a('T2', '7.1'),              // same ID, different values
      a('T3', '4.0', { nhs: '9000000008' }),       // bad check digit
      a('T4', '4.0', { unit: '' }),
      a('T5', 'HAEMOLYSED'),
    ].join('\n');
    const { body } = await upload(file);
    assert.deepEqual([body.total, body.imported, body.duplicates, body.held], [7, 1, 1, 5]);
    assert.equal((await results()).length, 1);
    const critical = (await held()).filter((r) => r.possibleFlag === 'critical');
    assert.equal(critical.length, 1); // the held 7.1 is still visible to a doctor
  });

  it('is safe to upload twice, and disputes a result that later changes', async () => {
    assert.equal((await upload([A_HEAD, a('T1', '4.0')].join('\n'))).body.duplicates, 1);
    assert.equal((await upload([A_HEAD, a('T1', '6.9')].join('\n'))).body.held, 1);
    const [r] = await results();
    assert.equal(r.value, 4);
    assert.equal(r.disputed, 1);
  });

  it('never merges a different date of birth into the same patient', async () => {
    const { body } = await upload([A_HEAD, a('T9', '4.0', { dob: '04/05/1980' })].join('\n'));
    assert.equal(body.held, 1);
    assert.equal((await results())[0].identityConflict, 1);
  });

  it('converts Lab C units and month-first dates', async () => {
    await upload([C_HEAD, 'C1,"PERSON, Test",04/05/1980,9000000009,HGB,6.4,g/dL,12/07/2025'].join('\n'));
    const r = (await results()).find((x) => x.testName === 'Haemoglobin');
    assert.deepEqual([r.value, r.unit, r.flag, r.collectedAt], [64, 'g/L', 'critical', '2025-12-07']);
  });

  it('lets lab staff correct a held row only if it then passes every check', async () => {
    await upload([A_HEAD, a('R1', '4.0', { unit: '' })].join('\n'));
    const open = async () => (await (await call('/imports/review-list', lab)).json() as any[]).find((r) => r.sourceId === 'R1');
    const row = await open();
    const correct = (changes: object, reason: string, cookie = lab) =>
      call(`/imports/rows/${row.id}/correct`, cookie, { changes, reason });

    assert.equal((await correct({ unit: 'mmol/L' }, 'Confirmed with lab', doctor)).status, 403);
    assert.equal((await correct({ unit: 'mmol/L' }, '')).status, 400); // no reason
    assert.equal((await correct({ unit: 'bananas' }, 'Confirmed with lab')).status, 400);
    assert.equal((await correct({ unit: 'mmol/L', birthDate: '01/01/1990' }, 'Confirmed with lab')).status, 400); // other patient
    assert.equal((await correct({ unit: 'mmol/L' }, 'Confirmed with lab')).status, 200);
    assert.equal((await correct({ unit: 'mmol/L' }, 'Confirmed with lab')).status, 409);
    assert.equal(await open(), undefined);
    assert.ok((await results()).some((r) => r.notes.some((n: string) => n.startsWith('Corrected by'))));
  });

  it('explains a held record and shows the other version of it', async () => {
    const rows = await held();
    const row = rows.find((r) => r.sourceId === 'T2' && r.source.value === '7.1');
    assert.match(row.severityReason, /6\.5 or higher/);
    assert.match(row.related[0], /same ID: K 4\.1/);
  });

  it('keeps a lab comment with the record after it is imported', async () => {
    await upload([A_HEAD, a('N1', '4.0', { unit: '' })].join('\n'));
    const row = ((await (await call('/imports/review-list', lab)).json()) as any[]).find((r) => r.sourceId === 'N1');
    const path = `/imports/rows/${row.id}/comments`;

    assert.equal((await call(path, doctor, { body: 'not my list' })).status, 403);
    assert.equal((await call(path, lab, { body: '  ' })).status, 400);
    assert.equal((await call(path, lab, { body: 'Phoned the lab' })).status, 200);
    await call(`/imports/rows/${row.id}/correct`, lab, { changes: { unit: 'mmol/L' }, reason: 'Confirmed with lab' });

    const result = (await results()).find((r) => r.comments.length);
    assert.equal(result.comments[0].body, 'Phoned the lab');
    assert.equal((await call(`/results/${result.id}/comments`, lab, { body: 'x' })).status, 403);
    assert.equal((await call(`/results/${result.id}/comments`, doctor, { body: 'Repeat in a week' })).status, 200);
    assert.equal((await results()).find((r) => r.id === result.id).comments.length, 2);
    assert.throws(() => t.db.exec('DELETE FROM comments'), /append-only/);
  });

  it('records who reviewed a result, once', async () => {
    const [r] = await results();
    assert.equal((await call(`/results/${r.id}/review`, doctor, undefined, 'POST')).status, 200);
    assert.equal((await call(`/results/${r.id}/review`, doctor, undefined, 'POST')).status, 409);
    const after = (await results()).find((x) => x.id === r.id);
    assert.equal(after.reviewedBy, 'Dr Demo');
    assert.ok(after.reviewedAt);
  });

  it('keeps an audit log that cannot be edited or deleted', () => {
    assert.throws(() => t.db.exec('DELETE FROM audit_log'), /append-only/);
    assert.throws(() => t.db.exec(`UPDATE audit_log SET username = 'x'`), /append-only/);
  });

  it('locks an account after repeated wrong passwords', async () => {
    const attempt = () => call('/auth/login', '', { username: 'labstaff', password: 'wrong' });
    for (let i = 0; i < 5; i++) assert.equal((await attempt()).status, 401);
    assert.equal((await attempt()).status, 429);
  });

  it('rejects a changing request that lacks the CSRF header', async () => {
    const res = await fetch(base + '/auth/logout', { method: 'POST', headers: { cookie: doctor } });
    assert.equal(res.status, 403);
  });

  describe('lab onboarding', () => {
    let admin = '';
    const draft = {
      code: 'D', name: 'Lab D', format: 'csv', dateOrder: 'DMY', fastingGlucose: false,
      csvHeader: ['id', 'nhs', 'name', 'dob', 'analyte', 'val', 'u', 'taken'],
      columns: { sourceId: 'id', nhsNumber: 'nhs', fullName: 'name', birthDate: 'dob', testCode: 'analyte', value: 'val', unit: 'u', collected: 'taken' },
      testAliases: { Kalium: 'K' },
      unitAliases: { 'mmol/litre': 'mmol/L' },
    };
    const sample = 'id,nhs,name,dob,analyte,val,u,taken\nD1,9000000017,Sample Patient,05/04/1980,Kalium,7.0,mmol/litre,01/12/2025';
    const send = (path: string, config: object, cookie = admin) => {
      const form = new FormData();
      form.set('file', new Blob([sample]), 'd.csv');
      form.set('config', JSON.stringify(config));
      return call(path, cookie, form);
    };

    before(async () => { admin = await signIn('ADMIN'); });

    it('is for admins only, and admins cannot read results', async () => {
      assert.equal((await send('/labs/preview', draft, lab)).status, 403);
      assert.equal((await call('/labs', doctor)).status, 403);
      assert.equal((await call('/results/search', admin, {})).status, 403);
    });

    it('previews without saving, then accepts the new lab once published', async () => {
      const count = (await results()).length;
      const preview = await (await send('/labs/preview', draft)).json();
      assert.deepEqual([preview.imported, preview.rows[0].flag], [1, 'critical']);
      assert.equal((await results()).length, count);
      assert.ok((await upload(sample)).body.error); // not published yet

      assert.equal((await send('/labs', draft)).status, 201);
      assert.equal((await upload(sample)).body.imported, 1);
    });

    it('refuses aliases that would redefine a known unit or test', async () => {
      assert.equal((await send('/labs', { ...draft, unitAliases: { 'mg/dL': 'mmol/L' } })).status, 400);
      assert.equal((await send('/labs', { ...draft, testAliases: { Sodium: 'K' } })).status, 400);
    });

    it('keeps every published version', async () => {
      assert.equal((await send('/labs', { ...draft, name: 'Lab D renamed' })).status, 201);
      const history = await (await call('/labs/D/versions', admin)).json();
      assert.deepEqual(history.map((v: any) => v.version), [2, 1]);
    });
  });
});
