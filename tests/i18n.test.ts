import { describe, expect, it } from 'vitest';
import { errorKey, i18n, rule, schema } from '../src/index.js';

const deepFreeze = <Value>(value: Value): Value => {
  if (typeof value === 'object' && value !== null) {
    for (const nested of Object.values(value)) {
      deepFreeze(nested);
    }
    Object.freeze(value);
  }
  return value;
};

describe('i18n.format', () => {
  it('substitutes every placeholder with its param', () => {
    expect(
      i18n.format('Between %{min} and %{max}, not %{min}', { min: 1, max: 100 }),
    ).toBe('Between 1 and 100, not 1');
  });

  it('keeps a placeholder that has no param', () => {
    expect(i18n.format('At least %{n} symbols', {})).toBe(
      'At least %{n} symbols',
    );
  });

  it('keeps an escaped placeholder as literal text', () => {
    expect(i18n.format('Write %%{n} to show %{n}', { n: 3 })).toBe(
      'Write %{n} to show 3',
    );
  });

  it('returns a template without placeholders unchanged', () => {
    expect(i18n.format('Required')).toBe('Required');
  });
});

describe('i18n.translate', () => {
  const minError = deepFreeze({
    field: 'f',
    key: errorKey.MIN,
    params: { min: 1 },
  });
  const FALLBACK = 'Invalid value';

  it.each([
    ['flat', deepFreeze({ 'validator.min': 'Min %{min}' })],
    ['nested', deepFreeze({ validator: { min: 'Min %{min}' } })],
  ])('finds a %s template and fills its params', (_shape, messages) => {
    expect(i18n.translate(minError, messages, FALLBACK)).toBe('Min 1');
  });

  it('looks up the whole key before the nested path', () => {
    const messages = deepFreeze({
      'custom.hint': 'Flat',
      custom: { hint: 'Nested' },
    });

    expect(
      i18n.translate(
        deepFreeze({ field: 'f', key: 'custom.hint' }),
        messages,
        FALLBACK,
      ),
    ).toBe('Flat');
  });

  it.each([
    [
      'a missing key',
      minError,
      deepFreeze({ validator: { max: 'Max %{max}' } }),
    ],
    [
      'a non-string leaf',
      minError,
      deepFreeze({ validator: { min: () => 'Min' } }),
    ],
    [
      'a missing param',
      deepFreeze({ field: 'f', key: errorKey.MIN }),
      deepFreeze({ 'validator.min': 'Min %{min}' }),
    ],
  ])('falls back on %s', (_case, error, messages) => {
    expect(i18n.translate(error, messages, FALLBACK)).toBe(FALLBACK);
  });

  it('keeps an escaped placeholder that has no param', () => {
    expect(
      i18n.translate(
        deepFreeze({ field: 'f', key: 'custom.hint' }),
        deepFreeze({ 'custom.hint': 'Write %%{n}' }),
        FALLBACK,
      ),
    ).toBe('Write %{n}');
  });
});

describe('built-in messages', () => {
  const failingChecks = [
    schema.checkField(undefined, 'f', [rule.required()]),
    schema.checkField(1, 'f', [rule.absent()]),
    schema.checkField(1, 'f', [rule.text()]),
    schema.checkField('a', 'f', [rule.length({ min: 2 })]),
    schema.checkField('abc', 'f', [rule.length({ max: 2 })]),
    schema.checkField('a@b', 'f', [rule.email()]),
    schema.checkField(1.5, 'f', [rule.integer()]),
    schema.checkField(0, 'f', [rule.id()]),
    schema.checkField(2_147_483_648, 'f', [rule.id()]),
    schema.checkField('1', 'f', [rule.number()]),
    schema.checkField('yes', 'f', [rule.boolean()]),
    schema.checkField('bus', 'f', [rule.oneOf(['car', 'truck'])]),
    schema.checkField('list', 'f', [rule.array()]),
    schema.checkField([], 'f', [rule.array({ min: 1 })]),
    schema.checkField([1, 2], 'f', [rule.array({ max: 1 })]),
    schema.checkField([1, 1], 'f', [rule.distinct()]),
    schema.check(null, {}),
  ];

  it.each([
    ['English', i18n.messagesEn],
    ['Russian', i18n.messagesRu],
  ])(
    '%s messages resolve every placeholder with the params a rule sends',
    async (_language, messages) => {
      const errors = (await Promise.all(failingChecks)).flat();
      const producedKeys = new Set(errors.map((error) => error.key));

      expect([...producedKeys].sort()).toEqual(Object.values(errorKey).sort());
      for (const error of errors) {
        const template = messages[error.key];
        expect(template).toBeTypeOf('string');
        expect(i18n.format(String(template), error.params)).not.toContain('%{');
      }
    },
  );
});
