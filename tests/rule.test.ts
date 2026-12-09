import { describe, expect, it, vi } from 'vitest';
import {
  errorKey,
  rule,
  schema,
  type Rule,
  type ValidationError,
} from '../src/index.js';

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

  it.each([undefined, 'value'])('accepts %j', async (value) => {
    expect(await errorsFor(optionalText, value)).toEqual([]);
  });

  it('runs its rules on null', async () => {
    expect(await errorsFor(optionalText, null)).toEqual(
      failureOf(errorKey.REQUIRED),
    );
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

describe('presence wrappers', () => {
  const checkedRule: Rule = ({ field }) => [{ field, key: 'custom.checked' }];

  it.each([
    { name: 'optional', wrap: rule.optional, value: undefined, isChecked: false },
    { name: 'optional', wrap: rule.optional, value: null, isChecked: true },
    { name: 'optional', wrap: rule.optional, value: '', isChecked: true },
    { name: 'optional', wrap: rule.optional, value: '  ', isChecked: true },
    { name: 'optional', wrap: rule.optional, value: 'x', isChecked: true },
    { name: 'nullable', wrap: rule.nullable, value: undefined, isChecked: true },
    { name: 'nullable', wrap: rule.nullable, value: null, isChecked: false },
    { name: 'nullable', wrap: rule.nullable, value: '', isChecked: true },
    { name: 'nullable', wrap: rule.nullable, value: '  ', isChecked: true },
    { name: 'nullable', wrap: rule.nullable, value: 'x', isChecked: true },
    { name: 'nullish', wrap: rule.nullish, value: undefined, isChecked: false },
    { name: 'nullish', wrap: rule.nullish, value: null, isChecked: false },
    { name: 'nullish', wrap: rule.nullish, value: '', isChecked: true },
    { name: 'nullish', wrap: rule.nullish, value: '  ', isChecked: true },
    { name: 'nullish', wrap: rule.nullish, value: 'x', isChecked: true },
    { name: 'ifFilled', wrap: rule.ifFilled, value: undefined, isChecked: false },
    { name: 'ifFilled', wrap: rule.ifFilled, value: null, isChecked: false },
    { name: 'ifFilled', wrap: rule.ifFilled, value: '', isChecked: false },
    { name: 'ifFilled', wrap: rule.ifFilled, value: '  ', isChecked: false },
    { name: 'ifFilled', wrap: rule.ifFilled, value: 'x', isChecked: true },
  ])(
    '$name with $value runs its rules: $isChecked',
    async ({ wrap, value, isChecked }) => {
      const errors = await errorsFor(wrap(checkedRule), value);

      if (isChecked) {
        expect(errors).toEqual(failureOf('custom.checked'));
      } else {
        expect(errors).toEqual([]);
      }
    },
  );

  it.each([
    { name: 'optional', wrap: rule.optional },
    { name: 'nullable', wrap: rule.nullable },
    { name: 'nullish', wrap: rule.nullish },
    { name: 'ifFilled', wrap: rule.ifFilled },
  ])('$name stops at the first failing rule', async ({ wrap }) => {
    const laterRule = vi.fn(() => []);

    const errors = await errorsFor(wrap(rule.text(), laterRule), 5);

    expect(errors).toEqual(failureOf(errorKey.TEXT));
    expect(laterRule).not.toHaveBeenCalled();
  });
});

describe('rule.text', () => {
  it('accepts a non-empty string', async () => {
    expect(await errorsFor(rule.text(), 'a')).toEqual([]);
  });

  it.each([undefined, null, '', '   '])('rejects %j as missing', async (value) => {
    expect(await errorsFor(rule.text(), value)).toEqual(
      failureOf(errorKey.REQUIRED),
    );
  });

  it.each(['', '  '])(
    'accepts %j without calling next when empty is allowed',
    async (value) => {
      const next = vi.fn(() => [{ field: FIELD, key: 'custom.taken' }]);

      const errors = await errorsFor(
        rule.text(Object.freeze({ allowEmpty: true }), next),
        value,
      );

      expect(errors).toEqual([]);
      expect(next).not.toHaveBeenCalled();
    },
  );

  it('refuses a function in place of the options', () => {
    const textWithNextFirst = rule.text as (next: unknown) => Rule;

    expect(() => textWithNextFirst(async () => [])).toThrow(TypeError);
  });

  it.each([5, true, {}, []])('rejects %j as not text', async (value) => {
    expect(await errorsFor(rule.text(), value)).toEqual(
      failureOf(errorKey.TEXT),
    );
  });

  it('passes the checked string and field to next and returns its errors', async () => {
    const next = vi.fn(() => [{ field: FIELD, key: 'custom.taken' }]);

    const errors = await errorsFor(rule.text({}, next), 'ACME');

    expect(next).toHaveBeenCalledWith('ACME', FIELD);
    expect(errors).toEqual(failureOf('custom.taken'));
  });

  it('does not call next for an empty string', async () => {
    const next = vi.fn(() => []);

    await errorsFor(rule.text({}, next), '');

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

  it('counts characters, not UTF-16 units', async () => {
    const atMost3 = rule.length({ max: 3 });

    expect(await errorsFor(atMost3, '😀😀😀')).toEqual([]);
    expect(await errorsFor(atMost3, 'abcd')).toEqual(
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

  it('keeps the sticky flag, stays repeatable and leaves the caller pattern alone', async () => {
    const callerPattern = /a/y;
    callerPattern.lastIndex = 5;
    const startsWithA = rule.matches(callerPattern, 'custom.a');

    expect(await errorsFor(startsWithA, 'a')).toEqual([]);
    expect(await errorsFor(startsWithA, 'a')).toEqual([]);
    expect(await errorsFor(startsWithA, 'ba')).toEqual(failureOf('custom.a'));
    expect(callerPattern.lastIndex).toBe(5);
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

  it('caps the length at 254 characters before checking the pattern', async () => {
    const longestEmail = `${'a'.repeat(242)}@example.com`;
    const tooLongEmail = `${'a'.repeat(243)}@example.com`;

    expect(await errorsFor(rule.email(), longestEmail)).toEqual([]);
    expect(await errorsFor(rule.email(), tooLongEmail)).toEqual(
      boundFailureOf(errorKey.LENGTH_MAX, { max: 254 }),
    );
  });

  it('treats only an empty string as empty', async () => {
    const emptyAllowed = rule.email({ allowEmpty: true });

    expect(await errorsFor(rule.email(), '  ')).toEqual(
      failureOf(errorKey.EMAIL),
    );
    expect(await errorsFor(emptyAllowed, ' '.repeat(255))).toEqual(
      boundFailureOf(errorKey.LENGTH_MAX, { max: 254 }),
    );
  });

  it('counts the length cap in characters, not UTF-16 units', async () => {
    const emojiEmail = `${'😀'.repeat(122)}@example.com`;

    expect(await errorsFor(rule.email(), emojiEmail)).toEqual([]);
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

  it.each([2 ** 53, 1e21])('rejects the unsafe integer %j', async (value) => {
    expect(await errorsFor(rule.integer(), value)).toEqual(
      failureOf(errorKey.INTEGER),
    );
  });

  it.each([2 ** 53, 1e21])(
    'rejects the unsafe integer %j within the bounds',
    async (value) => {
      expect(await errorsFor(rule.integer({ min: 1 }), value)).toEqual(
        failureOf(errorKey.INTEGER),
      );
    },
  );

  it('accepts the largest safe integer', async () => {
    expect(await errorsFor(rule.integer(), Number.MAX_SAFE_INTEGER)).toEqual([]);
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

  it('rejects a value outside the bounds', async () => {
    expect(await errorsFor(rule.number({ min: 0 }), -1)).toEqual(
      boundFailureOf(errorKey.MIN, { min: 0 }),
    );
    expect(await errorsFor(rule.number({ max: 5 }), 6)).toEqual(
      boundFailureOf(errorKey.MAX, { max: 5 }),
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

  it('compares numbers strictly', async () => {
    const seatCount = rule.oneOf([1, 2]);

    expect(await errorsFor(seatCount, 2)).toEqual([]);
    expect(await errorsFor(seatCount, '2')).toEqual([
      { field: FIELD, key: errorKey.ONE_OF, params: { values: '1, 2' } },
    ]);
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

  it('keeps the maximum for a number beyond safe integers', async () => {
    expect(await errorsFor(rule.id(), 1e21)).toEqual(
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

  it.each([false, null, undefined])(
    'treats %j from the finder as not found',
    async (found) => {
      const find = async () => found;

      expect(
        await errorsFor(rule.existingId(find, 'custom.notFound'), 7),
      ).toEqual(failureOf('custom.notFound'));
    },
  );

  it.each([true, { id: 7 }])(
    'accepts an id when the finder returns %j',
    async (found) => {
      const find = async () => found;

      expect(
        await errorsFor(rule.existingId(find, 'custom.notFound'), 7),
      ).toEqual([]);
    },
  );

  it('does not look up an invalid id', async () => {
    const find = vi.fn(async () => null);

    const errors = await errorsFor(rule.existingId(find, 'custom.notFound'), 0);

    expect(errors).toEqual(boundFailureOf(errorKey.MIN, { min: 1 }));
    expect(find).not.toHaveBeenCalled();
  });
});

describe('rule.existingIds', () => {
  it('looks up the unique ids once and marks the index of a missing id', async () => {
    const find = vi.fn(async () => [3, 9]);

    const errors = await errorsFor(
      rule.existingIds(find, 'custom.notFound'),
      [3, 5, 3, 9],
    );

    expect(find).toHaveBeenCalledTimes(1);
    expect(find).toHaveBeenCalledWith([3, 5, 9]);
    expect(errors).toEqual([{ field: `${FIELD}[1]`, key: 'custom.notFound' }]);
  });

  it('marks every index of a repeated missing id', async () => {
    const find = async () => [3];

    const errors = await errorsFor(
      rule.existingIds(find, 'custom.notFound'),
      [3, 5, 5],
    );

    expect(errors).toEqual([
      { field: `${FIELD}[1]`, key: 'custom.notFound' },
      { field: `${FIELD}[2]`, key: 'custom.notFound' },
    ]);
  });

  it('does not look up when an item is not a valid id', async () => {
    const find = vi.fn(async () => [3]);

    const errors = await errorsFor(
      rule.existingIds(find, 'custom.notFound'),
      [3, 0],
    );

    expect(errors).toEqual([
      { field: `${FIELD}[1]`, key: errorKey.MIN, params: { min: 1 } },
    ]);
    expect(find).not.toHaveBeenCalled();
  });

  it('looks up the ids in the order they first appear', async () => {
    const find = vi.fn(async () => [9, 3]);

    const errors = await errorsFor(
      rule.existingIds(find, 'custom.notFound'),
      [9, 3, 9],
    );

    expect(find).toHaveBeenCalledWith([9, 3]);
    expect(errors).toEqual([]);
  });

  it('does not look up an empty list', async () => {
    const find = vi.fn(async () => []);

    const errors = await errorsFor(rule.existingIds(find, 'custom.notFound'), []);

    expect(errors).toEqual([]);
    expect(find).not.toHaveBeenCalled();
  });

  it('rejects a missing value and a non-list', async () => {
    const existingCarriers = rule.existingIds(async () => [], 'custom.notFound');

    expect(await errorsFor(existingCarriers, undefined)).toEqual(
      failureOf(errorKey.REQUIRED),
    );
    expect(await errorsFor(existingCarriers, 3)).toEqual(
      failureOf(errorKey.ARRAY),
    );
  });
});

describe('rule.unique', () => {
  const OWN_ID = 7;

  it('accepts a free value', async () => {
    const findOwnerId = vi.fn(async () => null);

    const errors = await errorsFor(
      rule.unique(findOwnerId, 'custom.taken', OWN_ID),
      'WVW123',
    );

    expect(errors).toEqual([]);
    expect(findOwnerId).toHaveBeenCalledWith('WVW123');
  });

  it('accepts a value taken by the own record', async () => {
    const findOwnerId = async () => OWN_ID;

    expect(
      await errorsFor(rule.unique(findOwnerId, 'custom.taken', OWN_ID), 'WVW123'),
    ).toEqual([]);
  });

  it('rejects a value taken by another record', async () => {
    const findOwnerId = async () => 8;

    expect(
      await errorsFor(rule.unique(findOwnerId, 'custom.taken', OWN_ID), 'WVW123'),
    ).toEqual(failureOf('custom.taken'));
  });

  it('compares the owner id strictly', async () => {
    const findOwnerId = async () => '7';

    expect(
      await errorsFor(rule.unique(findOwnerId, 'custom.taken', OWN_ID), 'WVW123'),
    ).toEqual(failureOf('custom.taken'));
  });

  it.each(['', '  '])('rejects %j as missing without a lookup', async (value) => {
    const findOwnerId = vi.fn(async () => null);

    const errors = await errorsFor(
      rule.unique(findOwnerId, 'custom.taken', OWN_ID),
      value,
    );

    expect(errors).toEqual(failureOf(errorKey.REQUIRED));
    expect(findOwnerId).not.toHaveBeenCalled();
  });

  it('rejects a non-string', async () => {
    const findOwnerId = vi.fn(async () => null);

    expect(
      await errorsFor(rule.unique(findOwnerId, 'custom.taken', OWN_ID), 5),
    ).toEqual(failureOf(errorKey.TEXT));
  });
});

describe('rule.distinct', () => {
  it('reports every item equal to an earlier one', async () => {
    expect(await errorsFor(rule.distinct(), [1, 2, 1, 1])).toEqual([
      { field: `${FIELD}[2]`, key: errorKey.DUPLICATE },
      { field: `${FIELD}[3]`, key: errorKey.DUPLICATE },
    ]);
  });

  it('compares strings ignoring case when asked', async () => {
    expect(await errorsFor(rule.distinct(), ['A', 'a'])).toEqual([]);
    expect(
      await errorsFor(rule.distinct({ ignoreCase: true }), ['A', 'a']),
    ).toEqual([{ field: `${FIELD}[1]`, key: errorKey.DUPLICATE }]);
  });

  it('compares strictly and skips values that are not simple', async () => {
    expect(
      await errorsFor(rule.distinct(), [1, '1', true, 'true', null, null, {}, {}]),
    ).toEqual([]);
  });

  it('rejects a missing value and a non-list', async () => {
    expect(await errorsFor(rule.distinct(), null)).toEqual(
      failureOf(errorKey.REQUIRED),
    );
    expect(await errorsFor(rule.distinct(), 'list')).toEqual(
      failureOf(errorKey.ARRAY),
    );
  });
});

describe('rule.distinctBy', () => {
  it('reports the property of a repeated item and skips an item without it', async () => {
    const errors = await schema.checkField(
      [{ code: 'X' }, { code: 'X' }, {}, {}],
      'items',
      [rule.distinctBy('code')],
    );

    expect(errors).toEqual([{ field: 'items[1].code', key: errorKey.DUPLICATE }]);
  });
});

describe('rule.withKey', () => {
  it('replaces the key and keeps the params', async () => {
    const errors = await errorsFor(
      rule.withKey('custom.nameLong', rule.length({ max: 3 })),
      'abcd',
    );

    expect(errors).toEqual([
      { field: FIELD, key: 'custom.nameLong', params: { max: 3 } },
    ]);
  });

  it('passes when its rules pass', async () => {
    expect(
      await errorsFor(rule.withKey('custom.nameLong', rule.length({ max: 3 })), 'abc'),
    ).toEqual([]);
  });

  it('stops at the first failing rule', async () => {
    const laterRule = vi.fn(() => []);

    const errors = await errorsFor(
      rule.withKey('custom.replaced', rule.text(), laterRule),
      5,
    );

    expect(errors).toEqual(failureOf('custom.replaced'));
    expect(laterRule).not.toHaveBeenCalled();
  });

  it('builds new error objects and leaves the wrapped errors untouched', async () => {
    const firstError: ValidationError = Object.freeze({
      field: FIELD,
      key: 'custom.first',
    });
    const secondError: ValidationError = Object.freeze({
      field: FIELD,
      key: 'custom.second',
    });
    const ruleErrors: ValidationError[] = [firstError, secondError];
    Object.freeze(ruleErrors);
    const twoErrors: Rule = () => ruleErrors;

    const errors = await errorsFor(rule.withKey('custom.replaced', twoErrors), 'x');

    expect(errors).toEqual([
      { field: FIELD, key: 'custom.replaced' },
      { field: FIELD, key: 'custom.replaced' },
    ]);
    expect(errors[0]).not.toBe(firstError);
    expect(errors[1]).not.toBe(secondError);
    expect(await errorsFor(twoErrors, 'x')).toEqual([
      { field: FIELD, key: 'custom.first' },
      { field: FIELD, key: 'custom.second' },
    ]);
  });
});
