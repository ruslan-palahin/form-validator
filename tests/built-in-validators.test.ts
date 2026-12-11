import { describe, expect, it } from 'vitest';
import ElegantValidator, { type Schema } from '../src/index.js';

type FieldRules = Schema[string];

type Failure = { field: string; key: string; params?: Record<string, string | number> };

const ev = new ElegantValidator();

const failuresOf = async (
  value: unknown,
  rules: FieldRules,
): Promise<Failure[]> => {
  const result = await ev.isValid({ field: value }, { field: rules });
  return result.errorsArray.map((error) => ({
    field: error.field,
    key: error.key,
    params: error.params,
  }));
};

const failureOf = (key: string, params?: Record<string, string | number>): Failure[] => [
  { field: 'field', key, params },
];

describe('empty value convention', () => {
  const formatRules: FieldRules[] = [
    'text',
    [['length', 3]],
    'email',
    [['matches', '^x$']],
    'integer',
    'id',
    'number',
    'isNumeric',
    'boolean',
    [['oneOf', 'a']],
    [['arrayLength', 1]],
    'distinct',
    [['each', ['required']]],
    [['object', { name: 'required' }]],
    ev.hasMany({ name: 'required' }),
    ev.hasOne({ name: 'required' }),
  ];

  it.each([undefined, null, '', '   '])('every format rule passes %j', async (value) => {
    for (const rules of formatRules) {
      expect(await failuresOf(value, rules)).toEqual([]);
    }
  });

  it.each([undefined, null, '', '   '])('required fails %j', async (value) => {
    expect(await failuresOf(value, 'required')).toEqual(failureOf('required'));
  });

  it.each([0, false, 'a', [], {}])('required passes %j', async (value) => {
    expect(await failuresOf(value, 'required')).toEqual([]);
  });

  it.each([undefined, null, '', '   '])('absent passes %j', async (value) => {
    expect(await failuresOf(value, 'absent')).toEqual([]);
  });

  it.each([0, false, 'a'])('absent fails %j', async (value) => {
    expect(await failuresOf(value, 'absent')).toEqual(failureOf('notAllowed'));
  });
});

describe('built-in rules', () => {
  it.each([
    { rules: 'text', value: 'a', failures: [] },
    { rules: 'text', value: 5, failures: failureOf('text') },
    { rules: [['length', 3, 5]], value: 'abc', failures: [] },
    { rules: [['length', 3, 5]], value: 'abcde', failures: [] },
    { rules: [['length', 3, 5]], value: 'ab', failures: failureOf('length.min', { n: 3 }) },
    { rules: [['length', 3, 5]], value: 'abcdef', failures: failureOf('length.max', { n: 5 }) },
    { rules: [['length', 3, 5]], value: 12345, failures: failureOf('text') },
    { rules: [['length', 1, 3]], value: '😀😀😀', failures: [] },
    { rules: 'email', value: 'user@example.com', failures: [] },
    { rules: 'email', value: 'first.last@mail.example.org', failures: [] },
    { rules: 'email', value: 'user@example', failures: failureOf('email') },
    { rules: 'email', value: 'user@@example.com', failures: failureOf('email') },
    { rules: 'email', value: 'us er@example.com', failures: failureOf('email') },
    { rules: 'email', value: 'user@example..com', failures: failureOf('email') },
    { rules: 'email', value: 5, failures: failureOf('email') },
    { rules: 'email', value: `${'a'.repeat(248)}@x.com`, failures: [] },
    { rules: 'email', value: `${'a'.repeat(249)}@x.com`, failures: failureOf('email') },
    { rules: [['matches', '^[A-Z]{2}\\d+$']], value: 'AB12', failures: [] },
    { rules: [['matches', '^[A-Z]{2}\\d+$']], value: 'ab12', failures: failureOf('matches') },
    { rules: [['matches', '^[a-z]+$', 'i']], value: 'ABC', failures: [] },
    { rules: [['matches', '^\\d+$']], value: 12, failures: failureOf('matches') },
    { rules: 'integer', value: 5, failures: [] },
    { rules: 'integer', value: 1.5, failures: failureOf('integer') },
    { rules: 'integer', value: '5', failures: failureOf('integer') },
    { rules: 'integer', value: 2 ** 53, failures: failureOf('integer') },
    { rules: [['integer', 1, 10]], value: 0, failures: failureOf('min', { n: 1 }) },
    { rules: [['integer', 1, 10]], value: 11, failures: failureOf('max', { n: 10 }) },
    { rules: 'id', value: 1, failures: [] },
    { rules: 'id', value: 2147483647, failures: [] },
    { rules: 'id', value: 0, failures: failureOf('min', { n: 1 }) },
    { rules: 'id', value: 2147483648, failures: failureOf('max', { n: 2147483647 }) },
    { rules: 'id', value: '1', failures: failureOf('integer') },
    { rules: 'number', value: 1.5, failures: [] },
    { rules: 'number', value: Number.POSITIVE_INFINITY, failures: failureOf('number') },
    { rules: 'number', value: Number.NaN, failures: failureOf('number') },
    { rules: 'number', value: '1', failures: failureOf('number') },
    { rules: [['number', 0, 1]], value: -0.1, failures: failureOf('min', { n: 0 }) },
    { rules: [['number', 0, 1]], value: 1.1, failures: failureOf('max', { n: 1 }) },
    { rules: 'isNumeric', value: 10.1, failures: [] },
    { rules: 'isNumeric', value: '10.1', failures: [] },
    { rules: 'isNumeric', value: '10abc', failures: failureOf('isNumeric') },
    { rules: 'isNumeric', value: Number.NaN, failures: failureOf('isNumeric') },
    { rules: 'boolean', value: false, failures: [] },
    { rules: 'boolean', value: 'true', failures: failureOf('boolean') },
    { rules: [['oneOf', 'car', 'truck']], value: 'car', failures: [] },
    { rules: [['oneOf', 'car', 'truck']], value: 'bus', failures: failureOf('oneOf', { values: 'car, truck' }) },
    { rules: [['oneOf', 1, 2]], value: '1', failures: failureOf('oneOf', { values: '1, 2' }) },
    { rules: [['oneOf', true]], value: false, failures: failureOf('oneOf', { values: 'true' }) },
    { rules: [['arrayLength', 1, 2]], value: [1], failures: [] },
    { rules: [['arrayLength', 1, 2]], value: [], failures: failureOf('arrayLength.min', { n: 1 }) },
    { rules: [['arrayLength', 1, 2]], value: [1, 2, 3], failures: failureOf('arrayLength.max', { n: 2 }) },
    { rules: [['arrayLength', 1, 2]], value: 'abc', failures: failureOf('array') },
    { rules: 'distinct', value: ['a', 'b'], failures: [] },
    { rules: 'distinct', value: [1, '1', true, 'true'], failures: [] },
    { rules: 'distinct', value: ['', '  ', ''], failures: [] },
    { rules: 'distinct', value: 'abc', failures: failureOf('array') },
  ] satisfies { rules: FieldRules; value: unknown; failures: Failure[] }[])(
    '$rules with $value',
    async ({ rules, value, failures }) => {
      expect(await failuresOf(value, rules)).toEqual(failures);
    },
  );

  it('marks every repeated item of a list', async () => {
    expect(await failuresOf(['a', 'b', 'a', 'a'], 'distinct')).toEqual([
      { field: 'field[2]', key: 'duplicate' },
      { field: 'field[3]', key: 'duplicate' },
    ]);
  });

  it('compares list items by a property', async () => {
    const items = [{ code: 'x' }, { code: 'y' }, { code: 'x' }];

    expect(await failuresOf(items, [['distinct', 'code']])).toEqual([
      { field: 'field[2].code', key: 'duplicate' },
    ]);
  });

  it('converts 1.x string arguments of numeric rules to numbers', async () => {
    expect(await failuresOf('ab', 'length:3:5')).toEqual(
      failureOf('length.min', { n: 3 }),
    );
    expect(await failuresOf(11, 'integer:1:10')).toEqual(
      failureOf('max', { n: 10 }),
    );
    expect(await failuresOf([], 'arrayLength:1')).toEqual(
      failureOf('arrayLength.min', { n: 1 }),
    );
  });
});
