# elegant-validator

Typed validation rules for forms and API input.

- TypeScript, no dependencies, ESM.
- Rules are typed functions, not strings.
- Errors are data: `{ field, key, params }` with stable i18n keys and raw values, never translated text.
- A field stops at its first failing rule, so async checks run only on values that already passed.
- Nested objects and lists, with field paths like `address.city`, `items[2].name` and `tags[1]`.
- Never mutates its input and never returns it.

# Install

```
npm i elegant-validator
```

Requires Node.js 22 or newer. Version 2 is an ES module. In TypeScript use `"module": "NodeNext"` (or a bundler).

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

`schema.check(input, fields)` checks an object. Every field runs, in the order of the schema. An input that is not a plain object (`null`, an array, a `Date`, a `Map`, a class instance, a primitive) gives `[{ field: 'general', key: 'validator.object' }]`.

`schema.checkField(value, field, rules)` checks one value, such as a path or query parameter:

```ts
const errors = await schema.checkField(params.id, 'id', [rule.idText()]);
```

`schema.resultOf(errors)` builds `{ isValid, errors }`.

`schema.isJsonObject(value)` tells whether a value is a plain object: its prototype is `Object.prototype` or `null`. `schema.check` uses the same test for its input.

```ts
schema.isJsonObject({ plate: 'AB123' }); // true
schema.isJsonObject(Object.create(null)); // true
schema.isJsonObject([]); // false
schema.isJsonObject(new Date()); // false
schema.isJsonObject(new Map()); // false
```

# Rules

Each field takes a list of rules. They run in order and stop at the first failing one; the result has every error of that rule.

`rule.required`, `rule.absent` and the presence wrappers (`optional`, `nullable`, `nullish`, `ifFilled`) decide what a missing value means. Every other built-in rule treats `undefined` and `null` as missing and returns `validator.required` (`rule.withKey` returns its own key instead).

| Rule | Passes | Error key | Params |
| --- | --- | --- | --- |
| `rule.required()` | anything except `undefined` and `null` | `validator.required` | |
| `rule.absent()` | `undefined` or `null` | `validator.notAllowed` | |
| `rule.optional(...rules)` | `undefined`, otherwise runs `rules` | from `rules` | |
| `rule.nullable(...rules)` | `null`, otherwise runs `rules` | from `rules` | |
| `rule.nullish(...rules)` | `undefined` or `null`, otherwise runs `rules` | from `rules` | |
| `rule.ifFilled(...rules)` | `undefined`, `null`, `''` or only whitespace, otherwise runs `rules` | from `rules` | |
| `rule.text({ allowEmpty }, next?)` | a string with at least one non-whitespace character; `''` and only whitespace too with `allowEmpty: true` | `validator.text` (not a string), `validator.required` (`''` or only whitespace) | |
| `rule.length({ min, max })` | a string with that many characters (Unicode code points, like PostgreSQL `char_length`) | `validator.text`, `validator.length.min`, `validator.length.max` | `min`, `max` |
| `rule.matches(pattern, key)` | a string matching `pattern` | `validator.text`, your `key` | |
| `rule.email({ allowEmpty })` | an email address of at most 254 characters; `''` too with `allowEmpty: true` | `validator.text`, `validator.required` (`''`), `validator.length.max`, `validator.email` | `max`: `254` |
| `rule.integer({ min, max }, next?)` | a safe integer (`Number.isSafeInteger`) within the bounds | `validator.integer`, `validator.min`, `validator.max` | `min`, `max` |
| `rule.number({ min, max })` | a finite number within the bounds | `validator.number`, `validator.min`, `validator.max` | `min`, `max` |
| `rule.boolean()` | `true` or `false` | `validator.boolean` | |
| `rule.oneOf(values)` | one of the listed strings or numbers, compared with `===` | `validator.oneOf` | `values`: `'car, truck'` |
| `rule.id(next?)` | an integer from 1 to 2147483647 | `validator.integer`, `validator.min`, `validator.max` | `min`, `max` |
| `rule.idText(next?)` | a whole-number string, then the `id` range; `next` gets a number | `validator.required` (`''`), `validator.integer`, `validator.min`, `validator.max` | `min`, `max` |
| `rule.unixTime(next?)` | an integer from 0 to 2147483647 (seconds) | `validator.integer`, `validator.min`, `validator.max` | `min`, `max` |
| `rule.array({ min, max })` | a list with that many items | `validator.array`, `validator.arrayLength.min`, `validator.arrayLength.max` | `min`, `max` |
| `rule.distinct({ ignoreCase })` | a list where no item repeats an earlier one | `validator.array`, `validator.duplicate` on `field[i]` | |
| `rule.distinctBy(property, { ignoreCase })` | a list where no item's `property` repeats an earlier one | `validator.array`, `validator.duplicate` on `field[i].property` | |
| `rule.existingId(find, notFoundKey)` | an `id` for which `find(id)` returns a record or `true` | the `id` keys, your `notFoundKey` | `min`, `max` |
| `rule.existingIds(find, notFoundKey)` | a list of `id`s that all exist: `find(ids)` returns each of them | `validator.array`, the `id` keys on `field[i]`, your `notFoundKey` on `field[i]` | `min`, `max` |
| `rule.unique(findOwnerId, takenKey, ownId)` | a non-blank string that is free or used only by the record `ownId` | the `text` keys, your `takenKey` | |
| `rule.withKey(key, ...rules)` | whatever `rules` pass | your `key` | from `rules` |
| `schema.object(fields)` | a plain object whose fields pass | `validator.object`, nested errors | |
| `schema.each(...rules)` | a list whose every item passes `rules` | `validator.array`, item errors on `field[i]` | |

All built-in keys are exported as constants: `errorKey.REQUIRED`, `errorKey.LENGTH_MIN`, `errorKey.ONE_OF`, `errorKey.DUPLICATE` and so on.

## Presence wrappers

| Value | `optional` | `nullable` | `nullish` | `ifFilled` |
| --- | --- | --- | --- | --- |
| `undefined` | skip | check | skip | skip |
| `null` | check | skip | skip | skip |
| `''`, `'  '` | check | check | check | skip |
| `'x'` | check | check | check | check |

"Check" runs the wrapped rules until the first failing one; "skip" returns no errors.

```ts
const fields = {
  seats: [rule.optional(rule.integer({ min: 1, max: 9 }))],
  note: [rule.nullish(rule.text())],
  phone: [rule.ifFilled(rule.matches(/^\+?\d{7,15}$/, 'contact.phoneInvalid'))],
};

// body = { seats: null, phone: '  ' }
// errors => [{ field: 'seats', key: 'validator.required' }]
```

# Nested data

`schema.object(fields)` checks a nested object. `schema.each(...rules)` runs `rules` on every item of a list, with the field `field[i]`; items are checked in index order and the errors of all items are returned together. A list of objects is `schema.each(schema.object(fields))`; a `null` item in it gives `validator.required`. Put `rule.array({ min, max })` before `schema.each` to check the list size.

```ts
const errors = await schema.check(order, {
  address: [schema.object({ city: [rule.text()] })],
  items: [
    rule.array({ min: 1 }),
    schema.each(
      schema.object({ name: [rule.text()], quantity: [rule.integer({ min: 1 })] }),
    ),
  ],
  tags: [rule.optional(schema.each(rule.text(), rule.length({ max: 20 })))],
  note: [rule.optional(schema.object({ text: [rule.text()] }))],
});

// order = {
//   address: { city: '' },
//   items: [{ name: 'Tire', quantity: 4 }, { name: 'Rim', quantity: 0 }],
//   tags: ['winter', 7],
// }
// errors =>
// [
//   { field: 'address.city', key: 'validator.required' },
//   { field: 'items[1].quantity', key: 'validator.min', params: { min: 1 } },
//   { field: 'tags[1]', key: 'validator.text' },
// ]
```

## Repeated items

`rule.distinct()` gives `validator.duplicate` to every item equal to an earlier one. `rule.distinctBy(property)` does the same for a property of object items, on the field `field[i].property`. Only strings, numbers and booleans are compared, with `===`; `ignoreCase: true` compares strings through `toLowerCase()`. Other items and property values (objects, arrays, `null`, a missing property) are skipped; `rule.distinctBy` also skips items that are not plain objects, such as a class instance.

```ts
const errors = await schema.check(body, {
  tags: [rule.distinct({ ignoreCase: true })],
  items: [rule.distinctBy('code')],
});

// body = { tags: ['Winter', 'winter'], items: [{ code: 'X' }, { code: 'X' }, {}] }
// errors =>
// [
//   { field: 'tags[1]', key: 'validator.duplicate' },
//   { field: 'items[1].code', key: 'validator.duplicate' },
// ]
```

`distinct` is a rule of its field like any other: in `[schema.each(rule.id()), rule.distinct()]` it runs only after every item passed, so a repeat is reported once the item errors are fixed.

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

Rules that narrow the type (`text`, `integer`, `id`, `idText`, `unixTime`) take a typed follow-up `next(value, field)` as their last parameter. It runs only after the rule passed, so it is the place for database checks. `rule.text` takes its options first: `rule.text({}, next)`. With `allowEmpty: true` a blank value passes without calling `next`. A function as the first argument of `rule.text` (the 2.0 form `rule.text(next)`) throws a `TypeError` when the rule is created.

```ts
const fields = {
  vin: [
    rule.text({}, async (vin, field) =>
      (await vehicles.isVinBlocked(vin)) ? [{ field, key: 'vehicle.vinBlocked' }] : [],
    ),
  ],
};
```

An async rule is never called when an earlier rule of the same field failed.

Types for rules and lookups are exported: `Rule`, `Next`, `FindById`, `FindExistingIds`, `FindOwnerId`, `TextOptions`, `DistinctOptions`.

## Records that must exist

`rule.existingId(find, notFoundKey)` checks the value as `rule.id()`, then calls `find(id)`. `find` returns the record or a boolean: `null`, `undefined` and `false` mean not found, an object or `true` means found.

```ts
const fields = {
  carrierId: [rule.existingId((id) => carriers.findById(id), 'carrier.notFound')],
  driverId: [rule.optional(rule.existingId((id) => drivers.exists(id), 'driver.notFound'))],
};
```

`rule.existingIds(find, notFoundKey)` checks a list of ids with one lookup. Every item is checked as `rule.id()` first; when one fails, the result has the item errors and `find` is not called. Then `find` is called once with the unique ids in the order they first appear and returns the ids that exist. Every index whose id did not come back gets `notFoundKey`; a missing id that repeats gets it on each of its indexes. An empty list passes without a call.

```ts
const fields = {
  carrierIds: [
    rule.array({ max: 100 }),
    rule.existingIds((ids) => carriers.findExistingIds(ids), 'carrier.notFound'),
  ],
};

// body = { carrierIds: [3, 5, 3, 9] }, carriers 3 and 9 exist
// carriers.findExistingIds is called once, with [3, 5, 9]
// errors => [{ field: 'carrierIds[1]', key: 'carrier.notFound' }]

// body = { carrierIds: [3, 0] }
// carriers.findExistingIds is not called
// errors => [{ field: 'carrierIds[1]', key: 'validator.min', params: { min: 1 } }]
```

## Values that must be unique

`rule.unique(findOwnerId, takenKey, ownId)` checks the value as `rule.text()`, then calls `findOwnerId(value)`. It returns the id of the record that uses the value, or `null` / `undefined` when the value is free. The value passes when it is free or used by `ownId`; pass `null` when creating a record. A blank value gives `validator.required` and `findOwnerId` is not called.

The comparison with `ownId` is strict: `findOwnerId` must return ids of the same type as `ownId` (`5` and `'5'` differ).

```ts
const vehicleFields = (ownId: number | null) => ({
  vin: [
    rule.length({ max: 17 }),
    rule.unique((vin) => vehicles.findIdByVin(vin), 'vehicle.vinTaken', ownId),
  ],
});

const createErrors = await schema.check(createBody, vehicleFields(null));
const updateErrors = await schema.check(updateBody, vehicleFields(vehicleId));
```

`unique` does not guarantee uniqueness under concurrent writes: two requests can pass the check at the same time. Keep a unique index in the database.

## Your own error key

`rule.withKey(key, ...rules)` runs `rules` until the first failing one and returns its errors with your `key`. `field` and `params` stay; the errors are new objects, so the wrapped rule is not changed.

```ts
const fields = {
  code: [rule.text(), rule.withKey('vehicle.codeTooLong', rule.length({ max: 3 }))],
};

// body = { code: 'abcd' }
// errors => [{ field: 'code', key: 'vehicle.codeTooLong', params: { max: 3 } }]
```

# i18n

Errors carry keys and raw params. Translate them where they are shown.

`i18n.translate(error, messages, fallback)` returns the text for an error. It looks for the template by the whole key first (`messages['validator.min']`), then by the key's segments in nested objects (`messages.validator.min`), so flat and nested dictionaries both work. It returns `fallback` when no template is found, when the found value is not a string (for example an accessor function of a generated dictionary), or when a `%{name}` placeholder has no param.

```ts
import { i18n } from 'elegant-validator';

const messages = {
  validator: {
    required: 'Required',
    min: 'Must be at least %{min}',
  },
  vehicle: {
    vinTaken: 'This VIN is already used',
  },
};

i18n.translate({ field: 'seats', key: 'validator.min', params: { min: 1 } }, messages, 'Invalid value');
// => 'Must be at least 1'
i18n.translate({ field: 'vin', key: 'vehicle.vinTaken' }, messages, 'Invalid value');
// => 'This VIN is already used'
i18n.translate({ field: 'seats', key: 'validator.min' }, messages, 'Invalid value');
// => 'Invalid value' (the template needs min)
i18n.translate({ field: 'seats', key: 'validator.max', params: { max: 9 } }, messages, 'Invalid value');
// => 'Invalid value' (no template)
```

English and Russian messages for every built-in key are in `i18n.messagesEn` and `i18n.messagesRu`. To use your own messages with the built-in ones as a fallback, pass the built-in text as the fallback:

```ts
import { i18n, type ValidationError } from 'elegant-validator';

const appMessages = {
  'vehicle.vinTaken': 'This VIN is already used',
};

const messageOf = (error: ValidationError): string => {
  const builtInMessage = i18n.translate(error, i18n.messagesEn, 'Invalid value');
  return i18n.translate(error, appMessages, builtInMessage);
};

// messageOf({ field: 'name', key: 'validator.length.min', params: { min: 3 } })
// => 'Minimum 3 symbols required'
```

`i18n.format(template, params)` replaces `%{name}` with the param of that name; `%%{name}` stays as the literal text `%{name}`, and a placeholder without a param is left as is.

# Breaking changes in 2.1

2.1 changes the 2.0 API in these places; a `^2.0.0` range installs 2.1.

- `rule.text(next)` became `rule.text(options, next)`. A function as the first argument throws a `TypeError` when the rule is created. A string of only whitespace now gives `validator.required`; `rule.text({ allowEmpty: true })` lets `''` and whitespace pass without calling `next`.
- `rule.optional` skips only `undefined`; `null` now runs the wrapped rules. `rule.nullish` keeps the 2.0 behaviour of `optional`.
- `schema.each(fields)` became `schema.each(schema.object(fields))`; `schema.each(...rules)` checks items of any type. A `null` item in a list of objects gives `validator.required` instead of `validator.object`.
- `schema.check(input, fields, parent)` became `schema.check(input, fields)`.
- `schema.isJsonObject` is `true` only for plain objects (prototype `Object.prototype` or `null`), so `schema.check` and `schema.object` (including list items under `schema.each(schema.object(...))`) give `validator.object` for a `Date`, a `Map` or a class instance.
- `rule.integer` accepts only safe integers (`Number.isSafeInteger`): `rule.integer()` gives `validator.integer` for `2 ** 53` and `1e21`. The safe-integer test runs after the bounds, so rules with a `max` (`rule.id`, `rule.idText`, `rule.unixTime`, `rule.existingId`) still give `validator.max` with `{ max: 2147483647 }` for such values.
- `rule.existingId` treats `false` from `find` as not found. `FindById` is `(id: number) => Promise<object | boolean | null | undefined>` instead of `(id: number) => Promise<unknown>`.
- `rule.length` counts characters (Unicode code points) instead of UTF-16 units: `'😀😀😀'` passes `rule.length({ max: 3 })`.
- `rule.matches` drops only the `g` flag and keeps `y`; every check starts at position 0, and the caller's `RegExp` is not changed.
- `rule.email` gives `validator.length.max` with `{ max: 254 }` for a value longer than 254 characters, before the pattern check.
- `rule.number()` became `rule.number({ min, max })`, with `validator.min` and `validator.max`; calls without bounds work as before.
- `rule.oneOf` accepts numbers as well as strings, compared with `===`: `rule.oneOf([1, 2])` gives `validator.oneOf` for `'2'`.

# Migrating from 1.x

Version 2 is a new API; 1.x users can stay on 1.x.

- `new ElegantValidator(validators, messages)` and `isValid(form, schema)` are gone: use `schema.check(form, fields)` and `schema.resultOf(errors)`.
- String rules become factories: `'required'` → `rule.required()`, `'length:3:255'` → `rule.length({ min: 3, max: 255 })`, `'arrayLength:1:10'` → `rule.array({ min: 1, max: 10 })`, `'isNumeric'` → `rule.number()`, `'email'` → `rule.email()`.
- `hasOne(schema)` → `schema.object(fields)`, `hasMany(schema)` → `schema.each(schema.object(fields))`.
- Errors are `{ field, key, params }` instead of translated messages; translate them with `i18n.translate`. `defaultMessagesEn` and `defaultMessagesRu` became `i18n.messagesEn` and `i18n.messagesRu`, with new keys.
- Message params `{ n }` became `{ min }` and `{ max }`: rewrite `%{n}` in your length and array-length templates as `%{min}` or `%{max}`.
- `'isNumeric'` accepted numeric strings such as `'42'`; `rule.number()` gives `validator.number` for any string.
- `'length:0:N'` let `null` and a missing field pass: write `rule.nullish(rule.length({ max: N }))`. `''` still passes `rule.length({ min: 0 })`.
- A field stops at its first failing rule instead of collecting every message.
- `required` no longer rejects `''` or `false`: use `rule.text()` for non-blank strings and `rule.boolean()` for flags.
