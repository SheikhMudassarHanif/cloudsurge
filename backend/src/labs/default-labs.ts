import type { LabConfig } from '../domain/lab-config';

const header = (line: string) => line.split(',');

/** The three labs from the brief, as ordinary configurations an admin can revise. */
export const DEFAULT_LABS: LabConfig[] = [
  {
    code: 'A', name: 'Lab A', format: 'csv', dateOrder: 'DMY', fastingGlucose: true,
    csvHeader: header('result_id,nhs_number,patient_name,date_of_birth,test_code,test_name,result,unit,collected_date'),
    columns: {
      sourceId: 'result_id', nhsNumber: 'nhs_number', fullName: 'patient_name', birthDate: 'date_of_birth',
      testCode: 'test_code', testName: 'test_name', value: 'result', unit: 'unit', collected: 'collected_date',
    },
    testAliases: {}, unitAliases: {},
  },
  {
    code: 'B', name: 'Lab B', format: 'json', dateOrder: 'ISO', fastingGlucose: false,
    json: { matchPath: 'laboratory', matchValue: 'Lab B', recordsPath: 'reports', itemsPath: 'observations' },
    columns: {
      sourceId: 'observationId', nhsNumber: 'patient.nhsNumber', givenName: 'patient.givenName',
      familyName: 'patient.familyName', birthDate: 'patient.birthDate', testCode: 'test', value: 'value',
      unit: 'units', collected: 'collectedAt', labFlag: 'labFlag',
    },
    testAliases: {}, unitAliases: {},
  },
  {
    code: 'C', name: 'Lab C', format: 'csv', dateOrder: 'MDY', fastingGlucose: false,
    csvHeader: header('Accession No,Patient,DOB,NHS No,Analyte,Value,Units,Collected'),
    columns: {
      sourceId: 'Accession No', nhsNumber: 'NHS No', fullName: 'Patient', birthDate: 'DOB',
      testCode: 'Analyte', value: 'Value', unit: 'Units', collected: 'Collected',
    },
    testAliases: {}, unitAliases: {},
  },
];
