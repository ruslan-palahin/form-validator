# elegant-validator

Typed validation rules for forms and API input.

- TypeScript, no dependencies, ESM.
- Rules are typed functions, not strings.
- Errors are data: `{ field, key, params }` with stable i18n keys and raw values, never translated text.
- A field stops at its first failing rule, so async checks run only on values that already passed.
- Nested objects and lists, with field paths like `address.city` and `items[2].name`.
- Never mutates its input and never returns it.

# Install

```
npm i elegant-validator
```

Version 2 is an ES module. In TypeScript use `"module": "NodeNext"` (or a bundler).

# Example

```ts
import { rule, schema } from 'elegant-validator';

const errors = await schema.check(formData, {
  name: [rule.text(), rule.length({ max: 255 })],
  email: [rule.email({ allowEmpty: true })],
  type: [rule.oneOf(['car', 'truck'])],
  seats: [rule.optional(rule.integer({ min: 1, max: 9 }))],
});
const result = schema.resultOf(errors);

// formData = { name: '', email: 'a@b', type: 'bus' }
// result.isValid => false
// result.errors =>
// [
//   { field: 'name', key: 'validator.required' },
//   { field: 'email', key: 'validator.email' },
//   { field: 'type', key: 'validator.oneOf', params: { values: 'car, truck' } },
// ]
```

`schema.check(input, fields)` checks an object. Every field runs, in the order of the schema. An input that is not an object (null, an array, a primitive) gives `[{ field: 'general', key: 'validator.object' }]`.

`schema.checkField(value, field, rules)` checks one value, such as a path or query parameter:

```ts
const errors = await schema.checkField(params.id, 'id', [rule.idText()]);
```

`schema.resultOf(errors)` builds `{ isValid, errors }`.

# Rules

Each field takes a list of rules. They run in order and stop at the first failing one.

Every rule except `required`, `absent`, `optional` and `nullable` treats `undefined` and `null` as missing and returns `validator.required`. Wrap rules in `rule.optional(...)` when a field may be left out.

| Rule | Passes | Error key | Params |
| --- | --- | --- | --- |
| `rule.required()` | anything except `undefined` and `null` | `validator.required` | |
| `rule.absent()` | `undefined` or `null` | `validator.notAllowed` | |
| `rule.optional(...rules)` | `undefined` or `null`, otherwise runs `rules` | from `rules` | |
| `rule.nullable(...rules)` | `null`, otherwise runs `rules` | from `rules` | |
| `rule.text(next?)` | a non-empty string | `validator.text` (not a string), `validator.required` (empty) | |
| `rule.length({ min, max })` | a string of that length | `validator.text`, `validator.length.min`, `validator.length.max` | `min`, `max` |
| `rule.matches(pattern, key)` | a string matching `pattern` | `validator.text`, your `key` | |
| `rule.email({ allowEmpty })` | an email address; `''` too with `allowEmpty: true` | `validator.text`, `validator.email`, `validator.required` (empty) | |
| `rule.integer({ min, max }, next?)` | a whole number within the bounds | `validator.integer`, `validator.min`, `validator.max` | `min`, `max` |
| `rule.number()` | a finite number | `validator.number` | |
| `rule.boolean()` | `true` or `false` | `validator.boolean` | |
| `rule.oneOf(values)` | one of the listed strings | `validator.oneOf` | `values`: `'car, truck'` |
| `rule.id(next?)` | an integer from 1 to 2147483647 | `validator.integer`, `validator.min`, `validator.max` | `min`, `max` |
| `rule.idText(next?)` | a whole-number string, then the `id` range; `next` gets a number | `validator.required` (empty), `validator.integer`, `validator.min`, `validator.max` | `min`, `max` |
| `rule.unixTime(next?)` | an integer from 0 to 2147483647 (seconds) | `validator.integer`, `validator.min`, `validator.max` | `min`, `max` |
| `rule.array({ min, max })` | a list with that many items | `validator.array`, `validator.arrayLength.min`, `validator.arrayLength.max` | `min`, `max` |
| `rule.existingId(find, notFoundKey)` | an `id` for which `find(id)` returns a record | the `id` keys, your `notFoundKey` | |
| `schema.object(fields)` | an object whose fields pass | `validator.object`, nested errors | |
| `schema.each(fields)` | a list whose items pass | `validator.array`, `validator.object` (item), nested errors | |

All built-in keys are exported as constants: `errorKey.REQUIRED`, `errorKey.LENGTH_MIN`, `errorKey.ONE_OF` and so on.

# Nested data

```ts
const errors = await schema.check(order, {
  address: [schema.object({ city: [rule.text()] })],
  items: [
    rule.array({ min: 1 }),
    schema.each({ name: [rule.text()], quantity: [rule.integer({ min: 1 })] }),
  ],
  note: [rule.optional(schema.object({ text: [rule.text()] }))],
});

// order = { address: { city: '' }, items: [{ name: 'Tire', quantity: 4 }, { name: 'Rim', quantity: 0 }] }
// errors =>
// [
//   { field: 'address.city', key: 'validator.required' },
//   { field: 'items[1].quantity', key: 'validator.min', params: { min: 1 } },
// ]
```

# Custom and async rules

A custom rule is a plain function placed in the rules list. It receives the value and the field path and returns a list of errors, or a promise of one. An empty list means the value passed.

```ts
import type { Rule } from 'elegant-validator';

const evenNumber: Rule = ({ value, field }) =>
  typeof value === 'number' && value % 2 === 0
    ? []
    : [{ field, key: 'custom.even' }];

const fields = { seats: [rule.integer(), evenNumber] };
```

Rules that narrow the type (`text`, `integer`, `id`, `idText`, `unixTime`) take a typed follow-up `next(value, field)`. It runs only after the rule passed, so it is the place for database checks such as uniqueness:

```ts
const fields = {
  vin: [
    rule.text(async (vin, field) =>
      (await vehicles.isVinUsed(vin)) ? [{ field, key: 'vehicle.vinTaken' }] : [],
    ),
  ],
  carrierId: [rule.existingId((id) => carriers.findById(id), 'carrier.notFound')],
};
```

An async rule is never called when an earlier rule of the same field failed.

# i18n

Errors carry keys and raw params. Translate them where they are shown. `i18n.format(template, params)` replaces `%{name}` with the param of that name; `%%{name}` stays as the literal text `%{name}`, and a placeholder without a param is left as is.

English and Russian messages for every built-in key are in `i18n.messagesEn` and `i18n.messagesRu`.

```ts
import { i18n, type ValidationError } from 'elegant-validator';

const appMessages: Record<string, string> = {
  'vehicle.vinTaken': 'This VIN is already used',
};

const messageOf = (error: ValidationError): string => {
  const template =
    appMessages[error.key] ?? i18n.messagesEn[error.key] ?? 'Invalid value';
  return i18n.format(template, error.params);
};

// messageOf({ field: 'name', key: 'validator.length.min', params: { min: 3 } })
// => 'Minimum 3 symbols required'
```

# Migrating from 1.x

Version 2 is a new API; 1.x users can stay on 1.x.

- `new ElegantValidator(validators, messages)` and `isValid(form, schema)` are gone: use `schema.check(form, fields)` and `schema.resultOf(errors)`.
- String rules become factories: `'required'` → `rule.required()`, `'length:3:255'` → `rule.length({ min: 3, max: 255 })`, `'arrayLength:1:10'` → `rule.array({ min: 1, max: 10 })`, `'isNumeric'` → `rule.number()`, `'email'` → `rule.email()`.
- `hasOne(schema)` → `schema.object(fields)`, `hasMany(schema)` → `schema.each(fields)`.
- Errors are `{ field, key, params }` instead of translated messages; translate them with `i18n.format`. `defaultMessagesEn` and `defaultMessagesRu` became `i18n.messagesEn` and `i18n.messagesRu`, with new keys.
- A field stops at its first failing rule instead of collecting every message.
- `required` no longer rejects `''` or `false`: use `rule.text()` for non-empty strings and `rule.boolean()` for flags.
