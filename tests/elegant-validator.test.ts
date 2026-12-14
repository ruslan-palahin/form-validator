import { describe, expect, it, vi } from 'vitest';
import ElegantValidator, {
  defaultMessagesEn,
  defaultMessagesRu,
  uniqueValidator,
  type Validator,
  type ValidatorArgs,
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

const fieldsOf = (errors: { field: string }[]): string[] =>
  errors.map((error) => error.field);

describe('result', () => {
  it('returns the errors map, the errors array and the input as given', async () => {
    const ev = new ElegantValidator();
    const data = { email: 'a@b', name: 'Ann' };

    const result = await ev.isValid(data, {
      email: ['required', 'email', ['length', 5]],
      name: 'required',
    });

    expect(result.isValid).toBe(false);
    expect(result.errors).toEqual({
      email: ['Invalid email', 'Minimum 5 symbols required'],
    });
    expect(result.errorsArray).toStrictEqual([
      { field: 'email', key: 'email', message: 'Invalid email' },
      {
        field: 'email',
        key: 'length.min',
        params: { n: 5 },
        message: 'Minimum 5 symbols required',
      },
    ]);
    expect(result.resource).toBe(data);
  });

  it('is valid when no rule fails', async () => {
    const ev = new ElegantValidator();

    const result = await ev.isValid({ email: 'user@example.com' }, { email: ['required', 'email'] });

    expect(result).toEqual({
      isValid: true,
      errors: {},
      errorsArray: [],
      resource: { email: 'user@example.com' },
    });
  });

  it('uses the given messages', async () => {
    const ev = new ElegantValidator(undefined, defaultMessagesRu);

    const result = await ev.isValid({ name: '' }, { name: 'required' });

    expect(result.errors).toEqual({ name: ['Обязательно'] });
  });
});

describe('rule forms', () => {
  const ev = new ElegantValidator();

  it('accepts one rule name as the field value', async () => {
    const result = await ev.isValid({ name: '' }, { name: 'required' });

    expect(result.errors).toEqual({ name: ['Required'] });
  });

  it('passes tuple arguments as they are', async () => {
    const rule = vi.fn<Validator>(() => undefined);
    const customValidator = new ElegantValidator({ custom: rule });

    await customValidator.isValid({ name: 'x' }, { name: [['custom', 2, 'a', { deep: true }]] });

    expect(rule.mock.calls[0]?.[0].params).toEqual([2, 'a', { deep: true }]);
  });

  it('accepts a rule tuple without arguments', async () => {
    const result = await ev.isValid({ name: '' }, { name: [['required']] });

    expect(result.errors).toEqual({ name: ['Required'] });
  });

  it('accepts the 1.x string form with arguments', async () => {
    const result = await ev.isValid({ name: 'ab' }, { name: 'length:3:7' });

    expect(result.errorsArray).toEqual([
      { field: 'name', key: 'length.min', params: { n: 3 }, message: 'Minimum 3 symbols required' },
    ]);
  });

  it('accepts the object form with a message', async () => {
    const result = await ev.isValid(
      { name: 'ab' },
      { name: [{ name: 'length', params: [3], message: 'Too short' }] },
    );

    expect(result.errorsArray).toEqual([
      { field: 'name', key: 'length.min', params: { n: 3 }, message: 'Too short' },
    ]);
  });

  it('calls a message function of the object form with the rule arguments', async () => {
    const result = await ev.isValid(
      { email: '' },
      { email: [{ name: 'required', message: ({ fieldName }) => `${fieldName} is really required` }] },
    );

    expect(result.errors).toEqual({ email: ['email is really required'] });
  });

  it('replaces the key with the object form key and keeps the params', async () => {
    const keyedValidator = new ElegantValidator(undefined, { 'title.tooShort': 'Title needs %{n}+' });

    const result = await keyedValidator.isValid(
      { title: 'ab' },
      { title: [{ name: 'length', params: [3], key: 'title.tooShort' }] },
    );

    expect(result.errorsArray).toEqual([
      { field: 'title', key: 'title.tooShort', params: { n: 3 }, message: 'Title needs 3+' },
    ]);
  });

  it('runs an inline function rule', async () => {
    const result = await ev.isValid(
      { name: 'bar' },
      { name: ['required', ({ value }) => (value === 'foo' ? undefined : 'Foo is missing')] },
    );

    expect(result.errors).toEqual({ name: ['Foo is missing'] });
  });

  it('throws on an unknown rule name', async () => {
    await expect(
      // @ts-expect-error
      ev.isValid({ email: 'x' }, { email: ['required', 'nonexistent'] }),
    ).rejects.toThrow('Unknown rule "nonexistent" in field "email"');
  });

  it('throws when a rule tuple is written as the field value', async () => {
    await expect(
      // @ts-expect-error
      ev.isValid({ email: 'user@example.com' }, { email: ['length', 7, 255] }),
    ).rejects.toThrow('Unknown rule "7" in field "email"');
  });
});

describe('custom rules', () => {
  it('turns a returned string into a key and a message', async () => {
    const ev = new ElegantValidator({ even: ({ value }) => (value === 2 ? undefined : 'number.even') }, {
      'number.even': 'Must be even',
    });

    const result = await ev.isValid({ count: 3 }, { count: 'even' });

    expect(result.errorsArray).toEqual([{ field: 'count', key: 'number.even', message: 'Must be even' }]);
  });

  it('uses the returned string as the message when no message has that key', async () => {
    const ev = new ElegantValidator({ fooable: () => 'Foo is missing...' });

    const result = await ev.isValid({ name: 'bar' }, { name: 'fooable' });

    expect(result.errorsArray).toEqual([{ field: 'name', key: 'Foo is missing...', message: 'Foo is missing...' }]);
  });

  it('formats a returned key with its params', async () => {
    const ev = new ElegantValidator(
      { adult: async () => ({ key: 'age.tooYoung', params: { n: 18 } }) },
      { 'age.tooYoung': 'Must be %{n} or older' },
    );

    const result = await ev.isValid({ age: 16 }, { age: 'adult' });

    expect(result.errorsArray).toEqual([
      { field: 'age', key: 'age.tooYoung', params: { n: 18 }, message: 'Must be 18 or older' },
    ]);
  });

  it('passes a returned error array through with its fields', async () => {
    const ev = new ElegantValidator({
      orderedRange: () => [
        { field: 'range.to', key: 'range.order' },
        { field: 'range.from', key: 'range.order', message: 'Ready text' },
      ],
    });

    const result = await ev.isValid({ range: {} }, { range: 'orderedRange' });

    expect(result.errorsArray).toEqual([
      { field: 'range.to', key: 'range.order', message: 'range.order' },
      { field: 'range.from', key: 'range.order', message: 'Ready text' },
    ]);
  });

  it('overrides a built-in rule with a custom one of the same name', async () => {
    const ev = new ElegantValidator({ email: () => 'custom.email' });

    const result = await ev.isValid({ email: 'user@example.com' }, { email: 'email' });

    expect(result.errorsArray).toEqual([{ field: 'email', key: 'custom.email', message: 'custom.email' }]);
  });

  it('falls back to the key and keeps unknown placeholders in messages', async () => {
    const ev = new ElegantValidator(
      { first: () => ({ key: 'no.template' }), second: () => ({ key: 'partial', params: { a: 1 } }) },
      { partial: '%{a} and %{b}' },
    );

    const result = await ev.isValid({ value: 'x' }, { value: ['first', 'second'] });

    expect(result.errors).toEqual({ value: ['no.template', '1 and %{b}'] });
  });

  it.each([true, false, 0, {}])('throws when a rule returns %j', async (ruleResult) => {
    const ev = new ElegantValidator({
      // @ts-expect-error
      broken: () => ruleResult,
    });

    await expect(ev.isValid({ name: 'x' }, { name: 'broken' })).rejects.toThrow(
      'Rule in field "name" returned an unsupported result',
    );
  });
});

describe('nested data', () => {
  const ev = new ElegantValidator();

  it('checks every object of a list against a schema', async () => {
    const result = await ev.isValid(
      { items: [{ sku: 'A', quantity: 1 }, { sku: '', quantity: 0 }, 'text'] },
      { items: [['each', { sku: 'required', quantity: [['integer', 1]] }]] },
    );

    expect(result.errorsArray).toEqual([
      { field: 'items[1].sku', key: 'required', message: 'Required' },
      { field: 'items[1].quantity', key: 'min', params: { n: 1 }, message: 'Must be at least 1' },
      { field: 'items[2]', key: 'object', message: 'Invalid data' },
    ]);
  });

  it('checks every item of a list against rules', async () => {
    const result = await ev.isValid(
      { tags: ['ok', '', 'x'] },
      { tags: [['each', ['required', ['length', 2]]]] },
    );

    expect(fieldsOf(result.errorsArray)).toEqual(['tags[1]', 'tags[2]']);
    expect(result.errors).toEqual({
      'tags[1]': ['Required'],
      'tags[2]': ['Minimum 2 symbols required'],
    });
  });

  it('rejects a value that is not a list', async () => {
    const result = await ev.isValid({ tags: 'a' }, { tags: [['each', ['required']]] });

    expect(result.errorsArray).toEqual([{ field: 'tags', key: 'array', message: 'Must be a list' }]);
  });

  it('checks a nested object', async () => {
    const result = await ev.isValid(
      { address: { city: '' }, billing: 'text' },
      { address: [['object', { city: 'required' }]], billing: [['object', { city: 'required' }]] },
    );

    expect(result.errorsArray).toEqual([
      { field: 'address.city', key: 'required', message: 'Required' },
      { field: 'billing', key: 'object', message: 'Invalid data' },
    ]);
  });

  it('builds paths through several levels', async () => {
    const result = await ev.isValid(
      { order: { items: [{ sku: 'A' }, { sku: '' }] } },
      { order: [['object', { items: [['arrayLength', 1], ['each', { sku: 'required' }]] }]] },
    );

    expect(fieldsOf(result.errorsArray)).toEqual(['order.items[1].sku']);
  });

  it('keeps hasMany and hasOne as function forms of each and object', async () => {
    const data = {
      resources: [{ posts: [{ comments: [{ author: { id: null } }] }] }],
    };
    const schema = {
      resources: [
        ev.hasMany({
          posts: [ev.hasMany({ comments: [ev.hasMany({ author: ev.hasOne({ id: 'required' }) })] })],
        }),
      ],
    };

    const result = await ev.isValid(data, schema);

    expect(result.errors).toEqual({ 'resources[0].posts[0].comments[0].author.id': ['Required'] });
  });

  it('gives nested rules the item, the root data, the item index and the context', async () => {
    const seenArgs: ValidatorArgs[] = [];
    const recordArgs: Validator = (args) => {
      seenArgs.push(args);
      return undefined;
    };
    const argsValidator = new ElegantValidator({ recordArgs });
    const data = { items: [{ name: 'a' }, { name: 'b' }], tags: ['x'] };
    const context = { ownId: 7 };

    await argsValidator.isValid(
      data,
      { items: [['each', { name: 'recordArgs' }]], tags: [['each', ['recordArgs']]] },
      context,
    );

    expect(seenArgs.map((args) => args.fieldName)).toEqual(['name', 'name', 'tags[0]']);
    expect(seenArgs.map((args) => args.resource)).toEqual([data.items[0], data.items[1], data]);
    expect(seenArgs.map((args) => args.itemIndex)).toEqual([0, 1, 0]);
    for (const args of seenArgs) {
      expect(args.rootResource).toBe(data);
      expect(args.context).toBe(context);
    }
  });
});

describe('bail option', () => {
  it('runs every rule of a field by default', async () => {
    const laterRule = vi.fn<Validator>(() => 'later');
    const ev = new ElegantValidator({ laterRule });

    const result = await ev.isValid({ email: 'a@b' }, { email: ['email', 'laterRule'] });

    expect(result.errors).toEqual({ email: ['Invalid email', 'later'] });
    expect(laterRule).toHaveBeenCalledTimes(1);
  });

  it('stops a field at its first failing rule and still checks other fields', async () => {
    const laterRule = vi.fn<Validator>(() => 'later');
    const ev = new ElegantValidator({ laterRule }, defaultMessagesEn, { bail: true });

    const result = await ev.isValid(
      { email: 'a@b', name: 'Ann', items: [{ code: '' }] },
      { email: ['email', 'laterRule'], name: ['required', 'laterRule'], items: [['each', { code: ['required', 'laterRule'] }]] },
    );

    expect(result.errors).toEqual({ email: ['Invalid email'], name: ['later'], 'items[0].code': ['Required'] });
    expect(laterRule).toHaveBeenCalledTimes(1);
  });
});

describe('non-mutation', () => {
  const ev = new ElegantValidator({
    nameFree: uniqueValidator(async () => 7),
  });

  const inputsOf = () => ({
    data: {
      name: 'Ann',
      email: 'bad',
      address: { city: '' },
      items: [{ sku: 'A' }, { sku: '' }],
      tags: ['a', 'a'],
    },
    schema: {
      name: ['required', 'nameFree'],
      email: ['required', 'email', ['length', 3, 255]],
      address: [['object', { city: 'required' }]],
      items: [['arrayLength', 1], ['each', { sku: ['required', 'length:1:5'] }]],
      tags: ['distinct', ['each', ['required']]],
    } as const,
    context: { ownId: 7 },
  });

  it('leaves deep-frozen data, schema and context unchanged', async () => {
    const { data, schema, context } = deepFreeze(inputsOf());
    const snapshot = JSON.stringify({ data, schema, context });

    const result = await ev.isValid(data, schema, context);

    expect(fieldsOf(result.errorsArray)).toEqual(['email', 'address.city', 'items[1].sku', 'tags[1]']);
    expect(JSON.stringify({ data, schema, context })).toBe(snapshot);
  });

  it('leaves unfrozen data, schema and context unchanged', async () => {
    const { data, schema, context } = inputsOf();
    const snapshot = JSON.stringify({ data, schema, context });

    const result = await ev.isValid(data, schema, context);

    expect(fieldsOf(result.errorsArray)).toEqual(['email', 'address.city', 'items[1].sku', 'tags[1]']);
    expect(JSON.stringify({ data, schema, context })).toBe(snapshot);
    expect(Reflect.ownKeys(context)).toEqual(['ownId']);
  });
});

describe('t and format', () => {
  const ev = new ElegantValidator();

  it('translates a key with params', () => {
    expect(ev.t('length.min', { n: 3 })).toBe('Minimum 3 symbols required');
  });

  it('returns the key when there is no message', () => {
    expect(ev.t('unknown.key')).toBe('unknown.key');
  });

  it('formats placeholders, keeps escaped and missing ones', () => {
    expect(ev.format('Foo: %{foo}', { foo: 'bar' })).toBe('Foo: bar');
    expect(ev.format('Keep %%{foo}', { foo: 'bar' })).toBe('Keep %{foo}');
    expect(ev.format('Missing %{foo}')).toBe('Missing %{foo}');
  });
});
