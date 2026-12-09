import { describe, expect, it, vi } from 'vitest';
import {
  errorKey,
  rule,
  schema,
  type Rule,
  type ValidationError,
} from '../src/index.js';

const deepFreeze = <Value>(value: Value): Value => {
  if (typeof value === 'object' && value !== null) {
    for (const nested of Object.values(value)) {
      deepFreeze(nested);
    }
    Object.freeze(value);
  }
  return value;
};

describe('schema.check', () => {
  it('runs every field in schema order and collects their errors', async () => {
    const errors = await schema.check(
      { name: '', age: 1.5, email: 'not-an-email', note: 'kept' },
      {
        name: [rule.text()],
        age: [rule.integer()],
        email: [rule.email()],
        note: [rule.text()],
      },
    );

    expect(errors).toEqual([
      { field: 'name', key: errorKey.REQUIRED },
      { field: 'age', key: errorKey.INTEGER },
      { field: 'email', key: errorKey.EMAIL },
    ]);
  });

  it.each([null, undefined, [], 'text', 5])(
    'rejects a non-object input %j as general',
    async (input) => {
      expect(await schema.check(input, { name: [rule.text()] })).toEqual([
        { field: 'general', key: errorKey.OBJECT },
      ]);
    },
  );

  it('reads only own fields of the input', async () => {
    const errors = await schema.check({}, { constructor: [rule.required()] });

    expect(errors).toEqual([{ field: 'constructor', key: errorKey.REQUIRED }]);
  });

  it('prefixes field paths with the given parent', async () => {
    const errors = await schema.check(
      { areaId: 0 },
      { areaId: [rule.id()] },
      'location',
    );

    expect(errors).toEqual([
      { field: 'location.areaId', key: errorKey.MIN, params: { min: 1 } },
    ]);
  });
});

describe('rules of one field', () => {
  it('stop at the first failing rule', async () => {
    const errors = await schema.checkField(5, 'name', [
      rule.text(),
      rule.length({ min: 3 }),
    ]);

    expect(errors).toEqual([{ field: 'name', key: errorKey.TEXT }]);
  });

  it('do not call an async rule when an earlier rule failed', async () => {
    const isTaken = vi.fn(async () => [{ field: 'vin', key: 'custom.taken' }]);

    const errors = await schema.check(
      { vin: '' },
      { vin: [rule.text(), isTaken] },
    );

    expect(errors).toEqual([{ field: 'vin', key: errorKey.REQUIRED }]);
    expect(isTaken).not.toHaveBeenCalled();
  });

  it('call a custom rule with the value and its field path', async () => {
    const isTaken = vi.fn(async () => [{ field: 'items[0].vin', key: 'custom.taken' }]);

    const errors = await schema.check(
      { items: [{ vin: 'WVW123' }] },
      { items: [schema.each({ vin: [rule.text(), isTaken] })] },
    );

    expect(isTaken).toHaveBeenCalledWith({ value: 'WVW123', field: 'items[0].vin' });
    expect(errors).toEqual([{ field: 'items[0].vin', key: 'custom.taken' }]);
  });

  it('return every error of the failing custom rule', async () => {
    const twoErrors: Rule = ({ field }) => [
      { field, key: 'custom.first' },
      { field, key: 'custom.second' },
    ];

    const errors = await schema.checkField('x', 'code', [twoErrors, rule.text()]);

    expect(errors).toEqual([
      { field: 'code', key: 'custom.first' },
      { field: 'code', key: 'custom.second' },
    ]);
  });
});

describe('schema.checkField', () => {
  it('checks a single value under the given field name', async () => {
    expect(await schema.checkField('abc', 'id', [rule.idText()])).toEqual([
      { field: 'id', key: errorKey.INTEGER },
    ]);
    expect(await schema.checkField('12', 'id', [rule.idText()])).toEqual([]);
  });
});

describe('nested data', () => {
  const orderFields = {
    customer: [rule.text()],
    address: [schema.object({ city: [rule.text()], zip: [rule.length({ max: 5 })] })],
    items: [
      rule.array({ min: 1 }),
      schema.each({ name: [rule.text()], quantity: [rule.integer({ min: 1 })] }),
    ],
  };

  it('accepts valid nested data', async () => {
    const errors = await schema.check(
      {
        customer: 'Ann',
        address: { city: 'Kyiv', zip: '01001' },
        items: [{ name: 'Tire', quantity: 4 }],
      },
      orderFields,
    );

    expect(errors).toEqual([]);
  });

  it('reports object fields as parent.child and list items as parent[index].child', async () => {
    const errors = await schema.check(
      {
        customer: 'Ann',
        address: { city: '', zip: '010010' },
        items: [
          { name: 'Tire', quantity: 4 },
          { name: '', quantity: 0 },
        ],
      },
      orderFields,
    );

    expect(errors).toEqual([
      { field: 'address.city', key: errorKey.REQUIRED },
      { field: 'address.zip', key: errorKey.LENGTH_MAX, params: { max: 5 } },
      { field: 'items[1].name', key: errorKey.REQUIRED },
      { field: 'items[1].quantity', key: errorKey.MIN, params: { min: 1 } },
    ]);
  });

  it('builds paths through several levels', async () => {
    const errors = await schema.check(
      { orders: [{ address: { city: 5 } }] },
      {
        orders: [
          schema.each({ address: [schema.object({ city: [rule.text()] })] }),
        ],
      },
    );

    expect(errors).toEqual([
      { field: 'orders[0].address.city', key: errorKey.TEXT },
    ]);
  });

  it('rejects a missing or malformed nested object', async () => {
    const addressRules = [schema.object({ city: [rule.text()] })];

    expect(await schema.checkField(undefined, 'address', addressRules)).toEqual([
      { field: 'address', key: errorKey.REQUIRED },
    ]);
    expect(await schema.checkField('Kyiv', 'address', addressRules)).toEqual([
      { field: 'address', key: errorKey.OBJECT },
    ]);
  });

  it('rejects a missing list, a non-list and a non-object item', async () => {
    const itemRules = [schema.each({ name: [rule.text()] })];

    expect(await schema.checkField(null, 'items', itemRules)).toEqual([
      { field: 'items', key: errorKey.REQUIRED },
    ]);
    expect(await schema.checkField({}, 'items', itemRules)).toEqual([
      { field: 'items', key: errorKey.ARRAY },
    ]);
    expect(await schema.checkField(['Tire'], 'items', itemRules)).toEqual([
      { field: 'items[0]', key: errorKey.OBJECT },
    ]);
  });

  it('skips an optional nested object when it is absent', async () => {
    const errors = await schema.check(
      {},
      { address: [rule.optional(schema.object({ city: [rule.text()] }))] },
    );

    expect(errors).toEqual([]);
  });
});

describe('schema.resultOf', () => {
  it('is valid without errors', () => {
    expect(schema.resultOf([])).toEqual({ isValid: true, errors: [] });
  });

  it('is invalid with errors and returns a copy of them', () => {
    const errors: ValidationError[] = [{ field: 'name', key: errorKey.REQUIRED }];

    const result = schema.resultOf(errors);

    expect(result).toEqual({ isValid: false, errors });
    expect(result.errors).not.toBe(errors);
  });
});

describe('non-mutation', () => {
  it('validates deep-frozen input, schema and options without throwing', async () => {
    const input = deepFreeze({
      name: 'Ann',
      email: '',
      plate: 'AB1234',
      address: { city: 'Kyiv' },
      items: [{ name: 'Tire', tags: ['winter'] }],
    });
    const fields = deepFreeze({
      name: [rule.text(), rule.length(deepFreeze({ min: 2, max: 50 }))],
      email: [rule.email(deepFreeze({ allowEmpty: true }))],
      plate: [rule.matches(deepFreeze(/^[A-Z]{2}\d{4}$/g), 'custom.plate')],
      address: [schema.object(deepFreeze({ city: [rule.oneOf(deepFreeze(['Kyiv']))] }))],
      items: [rule.array(deepFreeze({ min: 1 })), schema.each({ name: [rule.text()] })],
    });

    const errors = await schema.check(input, fields);

    expect(errors).toEqual([]);
  });

  it('never returns the input or the errors a rule returned', async () => {
    const ruleErrors = deepFreeze([{ field: 'code', key: 'custom.code' }]);
    const constantFailure: Rule = () => ruleErrors;
    const input = deepFreeze({ code: 'x' });

    const fieldErrors = await schema.checkField(input.code, 'code', [constantFailure]);
    const objectErrors = await schema.check(input, { code: [constantFailure] });
    fieldErrors.push({ field: 'general', key: 'custom.extra' });

    expect(fieldErrors).not.toBe(ruleErrors);
    expect(objectErrors).not.toBe(ruleErrors);
    expect(ruleErrors).toEqual([{ field: 'code', key: 'custom.code' }]);
  });
});
