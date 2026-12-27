import type { LabConfig } from '../lab-config';
import { displayName, normaliseNhsNumber, parseDate, parseValue } from './fields';
import { flagResult } from './flagging';
import { conversionFactor, PLAUSIBLE, REFERENCE, testCodeFor, unitKey } from './reference';
import type { Checked, SourceRow } from '../types';

/** Validates one row. Collects every problem rather than stopping at the first. */
export function checkRow(row: SourceRow, today: string, lab: LabConfig): Checked {
  const reasons: string[] = [];
  const notes: string[] = [];
  const order = lab.dateOrder;
  const testFor = (name: string) => testCodeFor(name) ?? lab.testAliases[name.trim().toUpperCase()];
  if (row.shapeError) return { reasons: [row.shapeError] };

  if (!row.sourceId.trim()) reasons.push('Missing result ID');

  const nhsNumber = normaliseNhsNumber(row.nhsNumber);
  if (!row.nhsNumber.trim()) reasons.push('Missing NHS number');
  else if (!nhsNumber) reasons.push('NHS number is invalid (format or check digit)');

  const patientName = displayName(row.givenName, row.familyName);
  if (!row.givenName.trim() || !row.familyName.trim()) reasons.push('Incomplete patient name');

  const birthDate = parseDate(row.birthDate, order);
  if (!birthDate) reasons.push(`Invalid date of birth "${row.birthDate}"`);
  else if (birthDate > today) reasons.push('Date of birth is in the future');

  const collectedDay = parseDate(row.collected, order);
  if (!collectedDay) reasons.push(`Invalid collection date "${row.collected}"`);
  else if (collectedDay > today) reasons.push(`Collection date ${collectedDay} is in the future`);
  else if (birthDate && collectedDay < birthDate) reasons.push('Collected before the date of birth');

  const code = testFor(row.testCode);
  const ref = code ? REFERENCE.get(code) : undefined;
  if (!code || !ref) reasons.push(`Unknown test "${row.testCode.trim()}"`);
  else if (row.testName.trim() && testFor(row.testName) !== code) reasons.push('Test code and test name disagree');

  const parsed = parseValue(row.value);
  if (!row.value.trim()) reasons.push('No result value');
  else if (!parsed) reasons.push(`Result is not a number: "${row.value.trim()}"`);

  const unit = lab.unitAliases[unitKey(row.unit)] ?? row.unit;
  const factor = code ? conversionFactor(code, unit) : undefined;
  if (!row.unit.trim()) reasons.push('Missing unit');
  else if (code && factor === undefined) reasons.push(`Unit "${row.unit.trim()}" is not recognised for this test`);

  let value: number | undefined;
  let flag;
  if (parsed && ref && code && factor !== undefined) {
    value = Math.round(parsed.value * factor * 1000) / 1000;
    const [min, max] = PLAUSIBLE[code];
    if (parsed.value < 0) reasons.push('Result is negative');
    else {
      flag = flagResult(value, parsed.comparator, ref) ?? undefined;
      if (!flag) reasons.push(`"${row.value.trim()}" spans more than one flag level`);
      if (!parsed.comparator && (value < min || value > max))
        reasons.push(`Implausible value ${value} ${ref.unit}: check the unit or for a typing error`);
    }
    if (code === 'GLU' && !lab.fastingGlucose) notes.push('Lab did not state fasting status; fasting range applied');
    if (factor !== 1) notes.push(`Converted from ${row.value.trim()} ${row.unit.trim()}`);
  }

  // The lab's own flag is never trusted, but a disagreement is worth showing
  if (flag && row.labFlag === 'N' && flag !== 'normal') notes.push(`Lab marked this normal; portal flags it ${flag}`);

  if (reasons.length) return { reasons, possibleFlag: flag };
  return {
    reasons,
    result: {
      lab: row.lab,
      sourceId: row.sourceId.trim(),
      nhsNumber: nhsNumber!,
      patientName,
      birthDate: birthDate!,
      testCode: code!,
      testName: ref!.test_name,
      comparator: parsed!.comparator,
      value: value!,
      unit: ref!.unit,
      originalValue: row.value.trim(),
      originalUnit: row.unit.trim(),
      collectedAt: order === 'ISO' ? row.collected.trim() : collectedDay!,
      flag: flag!,
      labFlag: row.labFlag,
      notes,
    },
  };
}
