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

  it.each([null, undefined, [], 'text', 5, new Date(), new Map()])(
    'rejects a non-object input %j as general',
    async (input) => {
      expect(await schema.check(input, { name: [rule.text()] })).toEqual([
        { field: 'general', key: errorKey.OBJECT },
      ]);
    },
  );

  it('checks an object without a prototype like a plain object', async () => {
    const input = Object.assign(Object.create(null), { name: 'Ann', age: 0 });

    const errors = await schema.check(input, {
      name: [rule.text()],
      age: [rule.id()],
    });

    expect(errors).toEqual([
      { field: 'age', key: errorKey.MIN, params: { min: 1 } },
    ]);
  });

  it('reads only own fields of the input', async () => {
    const errors = await schema.check({}, { constructor: [rule.required()] });

    expect(errors).toEqual([{ field: 'constructor', key: errorKey.REQUIRED }]);
  });
});

describe('schema.isJsonObject', () => {
  it('accepts an object literal and an object without a prototype', () => {
    expect(schema.isJsonObject(deepFreeze({ plate: 'AB123' }))).toBe(true);
    expect(schema.isJsonObject(deepFreeze(Object.create(null)))).toBe(true);
  });

  it.each([new Date(), new Map(), []])('rejects %j', (value) => {
    expect(schema.isJsonObject(value)).toBe(false);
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
      { items: [schema.each(schema.object({ vin: [rule.text(), isTaken] }))] },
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
      schema.each(
        schema.object({ name: [rule.text()], quantity: [rule.integer({ min: 1 })] }),
      ),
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
          schema.each(
            schema.object({ address: [schema.object({ city: [rule.text()] })] }),
          ),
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
    const itemRules = [schema.each(schema.object({ name: [rule.text()] }))];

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

  it('reports a null item of an object list as missing', async () => {
    const itemRules = [schema.each(schema.object({ name: [rule.text()] }))];

    expect(await schema.checkField([{ name: 'A' }, {}], 'items', itemRules)).toEqual([
      { field: 'items[1].name', key: errorKey.REQUIRED },
    ]);
    expect(await schema.checkField([null], 'items', itemRules)).toEqual([
      { field: 'items[0]', key: errorKey.REQUIRED },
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

describe('schema.each', () => {
  const tagRules = [schema.each(rule.text())];

  it('runs its rules on every plain item', async () => {
    const errors = await schema.check({ tags: ['a', 7, ''] }, { tags: tagRules });

    expect(errors).toEqual([
      { field: 'tags[1]', key: errorKey.TEXT },
      { field: 'tags[2]', key: errorKey.REQUIRED },
    ]);
  });

  it('rejects a missing list and a non-list', async () => {
    expect(await schema.check({}, { tags: tagRules })).toEqual([
      { field: 'tags', key: errorKey.REQUIRED },
    ]);
    expect(await schema.check({ tags: 'a' }, { tags: tagRules })).toEqual([
      { field: 'tags', key: errorKey.ARRAY },
    ]);
  });

  it('stops each item at its first failing rule', async () => {
    const errors = await schema.checkField(['abcd', 5], 'tags', [
      schema.each(rule.text(), rule.length({ max: 3 })),
    ]);

    expect(errors).toEqual([
      { field: 'tags[0]', key: errorKey.LENGTH_MAX, params: { max: 3 } },
      { field: 'tags[1]', key: errorKey.TEXT },
    ]);
  });

  it('checks items one after another in index order', async () => {
    const steps: string[] = [];
    const recordingRule: Rule = async ({ field }) => {
      steps.push(`start ${field}`);
      await Promise.resolve();
      steps.push(`end ${field}`);
      return [];
    };

    await schema.checkField(deepFreeze(['a', 'b', 'c']), 'tags', [
      schema.each(recordingRule),
    ]);

    expect(steps).toEqual([
      'start tags[0]',
      'end tags[0]',
      'start tags[1]',
      'end tags[1]',
      'start tags[2]',
      'end tags[2]',
    ]);
  });
});

describe('many errors', () => {
  const ERROR_COUNT = 200_000;
  const numbers = new Array<number>(ERROR_COUNT).fill(7);

  it('collects an error for every item of a huge list', async () => {
    const errors = await schema.check(
      { tags: numbers },
      { tags: [schema.each(rule.text())] },
    );

    expect(errors).toHaveLength(ERROR_COUNT);
    expect(errors[ERROR_COUNT - 1]).toEqual({
      field: `tags[${ERROR_COUNT - 1}]`,
      key: errorKey.TEXT,
    });
  });

  it('collects every error of a huge nested list item', async () => {
    const errors = await schema.check(
      { groups: [numbers] },
      { groups: [schema.each(schema.each(rule.text()))] },
    );

    expect(errors).toHaveLength(ERROR_COUNT);
    expect(errors[0]).toEqual({ field: 'groups[0][0]', key: errorKey.TEXT });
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
      items: [
        rule.array(deepFreeze({ min: 1 })),
        schema.each(schema.object(deepFreeze({ name: [rule.text()] }))),
      ],
    });

    const errors = await schema.check(input, fields);

    expect(errors).toEqual([]);
  });

  it('runs the new rules on deep-frozen input and options without throwing', async () => {
    const input = deepFreeze({
      tags: ['winter', 'Winter'],
      codes: [{ code: 'X' }, { code: 'x' }],
      carrierIds: [3, 5, 3],
      vin: 'WVW123',
      name: 'Anna',
    });
    const fields = deepFreeze({
      tags: [
        schema.each(rule.text()),
        rule.distinct(deepFreeze({ ignoreCase: true })),
      ],
      codes: [rule.distinctBy('code', deepFreeze({ ignoreCase: true }))],
      carrierIds: [rule.existingIds(async () => [3], 'custom.carrierNotFound')],
      vin: [rule.unique(async () => 8, 'custom.vinTaken', 7)],
      name: [rule.withKey('custom.nameLong', rule.length(deepFreeze({ max: 3 })))],
    });

    const errors = await schema.check(input, fields);

    expect(errors).toEqual([
      { field: 'tags[1]', key: errorKey.DUPLICATE },
      { field: 'codes[1].code', key: errorKey.DUPLICATE },
      { field: 'carrierIds[1]', key: 'custom.carrierNotFound' },
      { field: 'vin', key: 'custom.vinTaken' },
      { field: 'name', key: 'custom.nameLong', params: { max: 3 } },
    ]);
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
