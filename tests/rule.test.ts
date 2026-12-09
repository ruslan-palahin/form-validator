import { describe, expect, it, vi } from 'vitest';
import { errorKey, rule, schema, type Rule } from '../src/index.js';

const FIELD = 'field';

const errorsFor = (fieldRule: Rule, value: unknown) =>
  schema.checkField(value, FIELD, [fieldRule]);

const failureOf = (key: string) => [{ field: FIELD, key }];

const boundFailureOf = (key: string, params: Record<string, number>) => [
  { field: FIELD, key, params },
];

describe('rule.required', () => {
  it.each([0, '', false, 'value'])('accepts %j', async (value) => {
    expect(await errorsFor(rule.required(), value)).toEqual([]);
  });

  it.each([undefined, null])('rejects %j', async (value) => {
    expect(await errorsFor(rule.required(), value)).toEqual(
      failureOf(errorKey.REQUIRED),
    );
  });
});

describe('rule.absent', () => {
  it.each([undefined, null])('accepts %j', async (value) => {
    expect(await errorsFor(rule.absent(), value)).toEqual([]);
  });

  it.each([0, '', false])('rejects %j', async (value) => {
    expect(await errorsFor(rule.absent(), value)).toEqual(
      failureOf(errorKey.NOT_ALLOWED),
    );
  });
});

describe('rule.optional', () => {
  const optionalText = rule.optional(rule.text());

  it.each([undefined, null, 'value'])('accepts %j', async (value) => {
    expect(await errorsFor(optionalText, value)).toEqual([]);
  });

  it('runs its rules on a present value', async () => {
    expect(await errorsFor(optionalText, 5)).toEqual(failureOf(errorKey.TEXT));
  });
});

describe('rule.nullable', () => {
  const nullableId = rule.nullable(rule.id());

  it.each([null, 1])('accepts %j', async (value) => {
    expect(await errorsFor(nullableId, value)).toEqual([]);
  });

  it('treats undefined as missing', async () => {
    expect(await errorsFor(nullableId, undefined)).toEqual(
      failureOf(errorKey.REQUIRED),
    );
  });

  it('runs its rules on a non-null value', async () => {
    expect(await errorsFor(nullableId, 0)).toEqual(
      boundFailureOf(errorKey.MIN, { min: 1 }),
    );
  });
});

describe('rule.text', () => {
  it('accepts a non-empty string', async () => {
    expect(await errorsFor(rule.text(), 'a')).toEqual([]);
  });

  it.each([undefined, null, ''])('rejects %j as missing', async (value) => {
    expect(await errorsFor(rule.text(), value)).toEqual(
      failureOf(errorKey.REQUIRED),
    );
  });

  it.each([5, true, {}, []])('rejects %j as not text', async (value) => {
    expect(await errorsFor(rule.text(), value)).toEqual(
      failureOf(errorKey.TEXT),
    );
  });

  it('passes the checked string and field to next and returns its errors', async () => {
    const next = vi.fn(() => [{ field: FIELD, key: 'custom.taken' }]);

    const errors = await errorsFor(rule.text(next), 'ACME');

    expect(next).toHaveBeenCalledWith('ACME', FIELD);
    expect(errors).toEqual(failureOf('custom.taken'));
  });

  it('does not call next when the value is not text', async () => {
    const next = vi.fn(() => []);

    await errorsFor(rule.text(next), '');

    expect(next).not.toHaveBeenCalled();
  });
});

describe('rule.length', () => {
  const between2And3 = rule.length({ min: 2, max: 3 });

  it.each(['ab', 'abc'])('accepts %j', async (value) => {
    expect(await errorsFor(between2And3, value)).toEqual([]);
  });

  it('rejects a short string with the minimum', async () => {
    expect(await errorsFor(between2And3, 'a')).toEqual(
      boundFailureOf(errorKey.LENGTH_MIN, { min: 2 }),
    );
  });

  it('rejects a long string with the maximum', async () => {
    expect(await errorsFor(between2And3, 'abcd')).toEqual(
      boundFailureOf(errorKey.LENGTH_MAX, { max: 3 }),
    );
  });

  it('accepts an empty string when the minimum is zero', async () => {
    expect(await errorsFor(rule.length({ min: 0, max: 3 }), '')).toEqual([]);
  });

  it('rejects a missing value and a non-string', async () => {
    expect(await errorsFor(between2And3, undefined)).toEqual(
      failureOf(errorKey.REQUIRED),
    );
    expect(await errorsFor(between2And3, 12)).toEqual(
      failureOf(errorKey.TEXT),
    );
  });
});

describe('rule.matches', () => {
  const plate = rule.matches(/^[A-Z]{2}\d{4}$/, 'custom.plate');

  it('accepts a matching string', async () => {
    expect(await errorsFor(plate, 'AB1234')).toEqual([]);
  });

  it('rejects a non-matching string with the given key', async () => {
    expect(await errorsFor(plate, 'ab1234')).toEqual(
      failureOf('custom.plate'),
    );
  });

  it('rejects a missing value and a non-string', async () => {
    expect(await errorsFor(plate, null)).toEqual(failureOf(errorKey.REQUIRED));
    expect(await errorsFor(plate, 1234)).toEqual(failureOf(errorKey.TEXT));
  });

  it('gives the same answer on every call with a global pattern', async () => {
    const digits = rule.matches(/^\d+$/g, 'custom.digits');

    expect(await errorsFor(digits, '42')).toEqual([]);
    expect(await errorsFor(digits, '42')).toEqual([]);
  });
});

describe('rule.email', () => {
  it.each(['a@b.co', 'first.last@mail.example.com'])(
    'accepts %j',
    async (value) => {
      expect(await errorsFor(rule.email(), value)).toEqual([]);
    },
  );

  it.each(['a@b', 'a@@b.co', 'a b@c.co', 'a@b..co'])(
    'rejects %j',
    async (value) => {
      expect(await errorsFor(rule.email(), value)).toEqual(
        failureOf(errorKey.EMAIL),
      );
    },
  );

  it('treats an empty string as missing unless empty is allowed', async () => {
    expect(await errorsFor(rule.email(), '')).toEqual(
      failureOf(errorKey.REQUIRED),
    );
    expect(await errorsFor(rule.email({ allowEmpty: true }), '')).toEqual([]);
  });

  it('still checks a non-empty value when empty is allowed', async () => {
    expect(await errorsFor(rule.email({ allowEmpty: true }), 'a@b')).toEqual(
      failureOf(errorKey.EMAIL),
    );
  });

  it('rejects a missing value and a non-string', async () => {
    expect(await errorsFor(rule.email(), undefined)).toEqual(
      failureOf(errorKey.REQUIRED),
    );
    expect(await errorsFor(rule.email(), 5)).toEqual(failureOf(errorKey.TEXT));
  });
});

describe('rule.integer', () => {
  const from1To10 = rule.integer({ min: 1, max: 10 });

  it.each([1, 10])('accepts %j', async (value) => {
    expect(await errorsFor(from1To10, value)).toEqual([]);
  });

  it('accepts any whole number without bounds', async () => {
    expect(await errorsFor(rule.integer(), -5)).toEqual([]);
  });

  it('rejects a value below the minimum', async () => {
    expect(await errorsFor(from1To10, 0)).toEqual(
      boundFailureOf(errorKey.MIN, { min: 1 }),
    );
  });

  it('rejects a value above the maximum', async () => {
    expect(await errorsFor(from1To10, 11)).toEqual(
      boundFailureOf(errorKey.MAX, { max: 10 }),
    );
  });

  it.each([1.5, '5', NaN, Infinity])('rejects %j', async (value) => {
    expect(await errorsFor(from1To10, value)).toEqual(
      failureOf(errorKey.INTEGER),
    );
  });

  it('rejects a missing value', async () => {
    expect(await errorsFor(from1To10, null)).toEqual(
      failureOf(errorKey.REQUIRED),
    );
  });

  it('calls next only after the bounds pass', async () => {
    const next = vi.fn(() => []);

    await errorsFor(rule.integer({ max: 10 }, next), 11);
    await errorsFor(rule.integer({ max: 10 }, next), 7);

    expect(next).toHaveBeenCalledTimes(1);
    expect(next).toHaveBeenCalledWith(7, FIELD);
  });
});

describe('rule.number', () => {
  it.each([0, -2, 1.5])('accepts %j', async (value) => {
    expect(await errorsFor(rule.number(), value)).toEqual([]);
  });

  it.each([NaN, Infinity, '1'])('rejects %j', async (value) => {
    expect(await errorsFor(rule.number(), value)).toEqual(
      failureOf(errorKey.NUMBER),
    );
  });

  it('rejects a missing value', async () => {
    expect(await errorsFor(rule.number(), undefined)).toEqual(
      failureOf(errorKey.REQUIRED),
    );
  });
});

describe('rule.boolean', () => {
  it.each([true, false])('accepts %j', async (value) => {
    expect(await errorsFor(rule.boolean(), value)).toEqual([]);
  });

  it.each(['true', 0])('rejects %j', async (value) => {
    expect(await errorsFor(rule.boolean(), value)).toEqual(
      failureOf(errorKey.BOOLEAN),
    );
  });

  it('rejects a missing value', async () => {
    expect(await errorsFor(rule.boolean(), null)).toEqual(
      failureOf(errorKey.REQUIRED),
    );
  });
});

describe('rule.oneOf', () => {
  const vehicleType = rule.oneOf(['car', 'truck']);

  it('accepts a listed value', async () => {
    expect(await errorsFor(vehicleType, 'truck')).toEqual([]);
  });

  it.each(['bus', 1])('rejects %j with the allowed values', async (value) => {
    expect(await errorsFor(vehicleType, value)).toEqual([
      { field: FIELD, key: errorKey.ONE_OF, params: { values: 'car, truck' } },
    ]);
  });

  it('rejects a missing value', async () => {
    expect(await errorsFor(vehicleType, undefined)).toEqual(
      failureOf(errorKey.REQUIRED),
    );
  });
});

describe('rule.id', () => {
  it.each([1, 2_147_483_647])('accepts %j', async (value) => {
    expect(await errorsFor(rule.id(), value)).toEqual([]);
  });

  it('rejects zero', async () => {
    expect(await errorsFor(rule.id(), 0)).toEqual(
      boundFailureOf(errorKey.MIN, { min: 1 }),
    );
  });

  it('rejects a value beyond a 32-bit integer column', async () => {
    expect(await errorsFor(rule.id(), 2_147_483_648)).toEqual(
      boundFailureOf(errorKey.MAX, { max: 2_147_483_647 }),
    );
  });

  it('rejects a numeric string', async () => {
    expect(await errorsFor(rule.id(), '1')).toEqual(
      failureOf(errorKey.INTEGER),
    );
  });

  it('passes the checked id to next', async () => {
    const next = vi.fn(() => []);

    await errorsFor(rule.id(next), 42);

    expect(next).toHaveBeenCalledWith(42, FIELD);
  });
});

describe('rule.idText', () => {
  it.each(['1', '2147483647'])('accepts %j', async (value) => {
    expect(await errorsFor(rule.idText(), value)).toEqual([]);
  });

  it('rejects zero with the id minimum', async () => {
    expect(await errorsFor(rule.idText(), '0')).toEqual(
      boundFailureOf(errorKey.MIN, { min: 1 }),
    );
  });

  it('rejects a value beyond a 32-bit integer column', async () => {
    expect(await errorsFor(rule.idText(), '2147483648')).toEqual(
      boundFailureOf(errorKey.MAX, { max: 2_147_483_647 }),
    );
  });

  it.each(['abc', '1.5', ' 1', '1e3', 5])('rejects %j', async (value) => {
    expect(await errorsFor(rule.idText(), value)).toEqual(
      failureOf(errorKey.INTEGER),
    );
  });

  it.each([undefined, ''])('rejects %j as missing', async (value) => {
    expect(await errorsFor(rule.idText(), value)).toEqual(
      failureOf(errorKey.REQUIRED),
    );
  });

  it('passes the id to next as a number', async () => {
    const next = vi.fn(() => []);

    await errorsFor(rule.idText(next), '42');

    expect(next).toHaveBeenCalledWith(42, FIELD);
  });
});

describe('rule.unixTime', () => {
  it.each([0, 2_147_483_647])('accepts %j', async (value) => {
    expect(await errorsFor(rule.unixTime(), value)).toEqual([]);
  });

  it('rejects a negative time', async () => {
    expect(await errorsFor(rule.unixTime(), -1)).toEqual(
      boundFailureOf(errorKey.MIN, { min: 0 }),
    );
  });

  it('rejects milliseconds beyond the integer column', async () => {
    expect(await errorsFor(rule.unixTime(), 1_765_000_000_000)).toEqual(
      boundFailureOf(errorKey.MAX, { max: 2_147_483_647 }),
    );
  });

  it('rejects a fractional time', async () => {
    expect(await errorsFor(rule.unixTime(), 1.5)).toEqual(
      failureOf(errorKey.INTEGER),
    );
  });
});

describe('rule.array', () => {
  const oneOrTwo = rule.array({ min: 1, max: 2 });

  it.each([[[1]], [[1, 2]]])('accepts %j', async (value) => {
    expect(await errorsFor(oneOrTwo, value)).toEqual([]);
  });

  it('rejects too few items', async () => {
    expect(await errorsFor(oneOrTwo, [])).toEqual(
      boundFailureOf(errorKey.ARRAY_LENGTH_MIN, { min: 1 }),
    );
  });

  it('rejects too many items', async () => {
    expect(await errorsFor(oneOrTwo, [1, 2, 3])).toEqual(
      boundFailureOf(errorKey.ARRAY_LENGTH_MAX, { max: 2 }),
    );
  });

  it.each(['list', {}])('rejects %j as not a list', async (value) => {
    expect(await errorsFor(oneOrTwo, value)).toEqual(
      failureOf(errorKey.ARRAY),
    );
  });

  it('rejects a missing value', async () => {
    expect(await errorsFor(oneOrTwo, undefined)).toEqual(
      failureOf(errorKey.REQUIRED),
    );
  });
});

describe('rule.existingId', () => {
  it('accepts an id whose record is found', async () => {
    const find = vi.fn(async (id: number) => ({ id }));

    expect(
      await errorsFor(rule.existingId(find, 'custom.notFound'), 7),
    ).toEqual([]);
    expect(find).toHaveBeenCalledWith(7);
  });

  it.each([null, undefined])(
    'rejects an id when the finder returns %j',
    async (found) => {
      const find = async () => found;

      expect(
        await errorsFor(rule.existingId(find, 'custom.notFound'), 7),
      ).toEqual(failureOf('custom.notFound'));
    },
  );

  it('does not look up an invalid id', async () => {
    const find = vi.fn(async () => null);

    const errors = await errorsFor(rule.existingId(find, 'custom.notFound'), 0);

    expect(errors).toEqual(boundFailureOf(errorKey.MIN, { min: 1 }));
    expect(find).not.toHaveBeenCalled();
  });
});
