# Motivation

- Lightweight: no dependencies, under 5 KB gzipped
- Friendly to UI frameworks (vue, react, mobile) and API servers
- Supports deep nesting
- Schemas are plain data: keep them in code, JSON or a database
- Framework agnostic
- Async & fast
- i18n
- Typed: a typo in a rule name does not compile

# Install

```
npm i elegant-validator
```

Requires Node.js 22 or newer. The package is an ES module; in TypeScript use `"module": "NodeNext"` or a bundler.

# Demo

```ts
import ElegantValidator from 'elegant-validator';

// built-in rules and English messages are ready, no arguments needed
const ev = new ElegantValidator();

const formData = { email: 'email@example.com', name: '' };
const { isValid, errors, errorsArray } = await ev.isValid(formData, {
  email: ['required', 'email', ['length', 7, 255]],
  name: ['required', ['length', 3, 255]],
});

// isValid => false
// errors => { name: ['Required'] }
// errorsArray => [{ field: 'name', key: 'required', message: 'Required' }]
```

# Schema

A schema maps field names to rules. A field takes one rule or a list of rules. Every rule of the list runs, in order (see [Stop at the first failing rule](#stop-at-the-first-failing-rule)).

## Rule forms

| Form | Example | Meaning |
| --- | --- | --- |
| `'name'` | `'required'` | a rule without arguments |
| `['name', ...args]` | `['length', 7, 255]` | a rule with arguments; the main form, numbers stay numbers |
| `'name:a:b'` | `'length:7:255'` | the 1.x string form; arguments arrive as strings. Numeric built-ins (`length`, `integer`, `number`, `arrayLength`) convert them to numbers; `oneOf` compares them as strings, so use a tuple for numbers and booleans: `['oneOf', 1, 2]` |
| `{ name, params, message, key }` | `{ name: 'length', params: [7, 255], message: 'Email length must be 7-255 symbols' }` | `message` (a string or a function of the [rule arguments](#input-arguments)) replaces the text; `key` replaces the error key |
| a function | `({ value }) => (value === 'root' ? 'Reserved' : undefined)` | an inline [custom rule](#custom-rules) |
| `['each', schemaOrRules]` | `['each', { sku: 'required' }]` | every item of a list, see [Nested data](#nested-data) |
| `['object', schema]` | `['object', { city: 'required' }]` | a nested object, see [Nested data](#nested-data) |

A rule with arguments always sits inside the field's list: `email: [['length', 7, 255]]`. Written as `email: ['length', 7, 255]`, it is a list of three rules, and `7` is not a rule name.

An unknown rule name is a programming error: `isValid` rejects with `Error('Unknown rule "<name>" in field "<field>"')`. TypeScript reports it at compile time (see [TypeScript](#typescript)).

The string form splits arguments on `:`, so a `matches` pattern with a `:` needs a tuple.

```ts
const { errorsArray } = await ev.isValid(
  { name: '', email: 'mail@example.com', code: 'ab', role: 'guest', nickname: 'root' },
  {
    name: 'required',
    email: ['required', 'email', ['length', 7, 255]],
    code: 'length:3:8',
    role: [{ name: 'oneOf', params: ['admin', 'user'], message: 'Pick a role' }],
    nickname: [({ value }) => (value === 'root' ? 'This nickname is reserved' : undefined)],
  },
);

// errorsArray =>
// [
//   { field: 'name', key: 'required', message: 'Required' },
//   { field: 'code', key: 'length.min', params: { n: 3 }, message: 'Minimum 3 symbols required' },
//   { field: 'role', key: 'oneOf', params: { values: 'admin, user' }, message: 'Pick a role' },
//   { field: 'nickname', key: 'This nickname is reserved', message: 'This nickname is reserved' },
// ]
```

# Built-in rules

Built-in rules are always registered. A custom rule with the same name replaces one.

**Empty values.** A value is empty when it is `undefined`, `null`, or a string that is empty or only whitespace. Every rule except `required` and `absent` passes an empty value, so an empty field gets one message from `required` instead of one per rule. Add `required` to the fields that must be filled.

| Rule | Arguments | Fails when | Key | Params |
| --- | --- | --- | --- | --- |
| `required` | | the value is empty | `required` | |
| `absent` | | the value is not empty | `notAllowed` | |
| `text` | | not a string | `text` | |
| `length` | `min`, `max?` | not a string (`text`), or the number of characters (Unicode code points) is outside the bounds | `text`, `length.min`, `length.max` | `n` |
| `email` | | not a string, longer than 254 characters, or not `local@domain.tld` | `email` | |
| `matches` | `pattern`, `flags?` | not a string, or does not match `new RegExp(pattern, flags)` | `matches` | |
| `integer` | `min?`, `max?` | not a safe integer number (`Number.isSafeInteger`), or outside the bounds | `integer`, `min`, `max` | `n` |
| `id` | | not an integer from 1 to 2147483647 | `integer`, `min`, `max` | `n` |
| `number` | `min?`, `max?` | not a finite number, or outside the bounds | `number`, `min`, `max` | `n` |
| `isNumeric` | | neither a number nor a numeric string such as `'42'` or `'1.5'` | `isNumeric` | |
| `boolean` | | not `true` or `false` | `boolean` | |
| `oneOf` | `...values` | not strictly equal (`===`) to one of the values | `oneOf` | `values`, such as `'car, truck'` |
| `arrayLength` | `min`, `max?` | not a list (`array`), or the number of items is outside the bounds | `array`, `arrayLength.min`, `arrayLength.max` | `n` |
| `distinct` | `property?` | an item equals an earlier item; with `property`, compares `item[property]` | `array`, `duplicate` on `field[i]` or `field[i].property` | |
| `each` | a schema or a list of rules | see [Nested data](#nested-data) | `array`, `object`, errors of the items | |
| `object` | a schema | see [Nested data](#nested-data) | `object`, errors of the nested fields | |

- `required` passes `false` and `0`. For a checkbox that must be ticked, use `['oneOf', true]`.
- `integer`, `id` and `number` accept numbers only: `'5'` fails them with `integer` or `number`. Use `isNumeric` for numeric strings.
- `distinct` compares only strings, numbers and booleans and skips empty values.

```ts
const { errorsArray } = await ev.isValid(
  { title: 'Hi', seats: 0, type: 'bus', tags: ['a', 'b', 'a'], phone: '  ', agreed: false },
  {
    title: [['length', 3, 100]],
    seats: [['integer', 1, 9]],
    type: [['oneOf', 'car', 'truck']],
    tags: [['arrayLength', 1, 5], 'distinct'],
    phone: [['matches', '^\\+?[0-9]{7,15}$']],
    agreed: [{ name: 'oneOf', params: [true], message: 'Please accept the terms' }],
  },
);

// errorsArray =>
// [
//   { field: 'title', key: 'length.min', params: { n: 3 }, message: 'Minimum 3 symbols required' },
//   { field: 'seats', key: 'min', params: { n: 1 }, message: 'Must be at least 1' },
//   { field: 'type', key: 'oneOf', params: { values: 'car, truck' }, message: 'Must be one of: car, truck' },
//   { field: 'tags[2]', key: 'duplicate', message: 'Duplicate value' },
//   { field: 'agreed', key: 'oneOf', params: { values: 'true' }, message: 'Please accept the terms' },
// ]
// phone is only whitespace, so it is empty and passes
```

# Nested data

- `['each', schema]` checks every item of a list as an object: errors go to `items[2].sku`. An item that is not an object gets `object` on `items[2]`.
- `['each', rules]` checks every item of a list with the rules: errors go to `tags[2]`.
- `['object', schema]` checks a nested object: errors go to `address.city`. A value that is not an object gets `object`.
- A value that is not a list gets `array` from `each`. An empty value passes `each` and `object`. An empty item passes too, unless its rules include `required`. An empty list passes: add `['arrayLength', 1]` when the list needs items.

```ts
import ElegantValidator, { type Schema } from 'elegant-validator';

const ev = new ElegantValidator();

const positionSchema: Schema = {
  title: ['required', ['length', 10, 255]],
  technologies: [
    ['arrayLength', 1, 10],
    ['each', { name: 'required', experience: [['integer', 0, 50]] }],
  ],
  tags: [['each', ['required', ['length', 2, 20]]], 'distinct'],
  office: [['object', { city: 'required' }]],
};

const formData = {
  title: 'Validator developer',
  technologies: [
    { name: 'nodejs', experience: 10 },
    { name: '', experience: 99 },
  ],
  tags: ['ts', 'x', 'ts'],
  office: { city: '' },
};

const { errors } = await ev.isValid(formData, positionSchema);

// errors =>
// {
//   'technologies[1].name': ['Required'],
//   'technologies[1].experience': ['Must be at most 50'],
//   'tags[1]': ['Minimum 2 symbols required'],
//   'tags[2]': ['Duplicate value'],
//   'office.city': ['Required'],
// }
```

Nesting goes as deep as the data. Use the error path in the UI to show the message next to its input:

```ts
const form = {
  resources: [{ posts: [{ comments: [{ author: { id: null } }] }] }],
};

const { errors } = await ev.isValid(form, {
  resources: [['each', {
    posts: [['each', {
      comments: [['each', {
        author: [['object', { id: 'required' }]],
      }]],
    }]],
  }]],
});

// errors => { 'resources[0].posts[0].comments[0].author.id': ['Required'] }
```

## Schemas as data

A schema of rule names, tuples and objects is plain data: store it as JSON and validate with it later.

```ts
const storedSchema = JSON.stringify({
  sku: ['required', ['length', 1, 20]],
  items: [['each', { quantity: ['required', ['integer', 1]] }]],
});

const schema = JSON.parse(storedSchema) as Schema;
const { errors } = await ev.isValid({ sku: 'A-1', items: [{ quantity: 0 }] }, schema);

// errors => { 'items[0].quantity': ['Must be at least 1'] }
```

Functions do not survive JSON: in a stored schema, use rule names registered in the constructor instead of inline functions, `hasMany` and `hasOne`.

## hasMany and hasOne

`ev.hasMany(schema)` and `ev.hasOne(schema)` are the 1.x function forms of `['each', schema]` and `['object', schema]`. They work the same way.

```ts
const addressSchema: Schema = { planet: 'required', city: 'required' };

const { errors } = await ev.isValid(
  {
    email: 'email@gmail.sirius',
    shippingAddress: { planet: 'KP-X', city: '' },
    previousAddresses: [{ planet: '', city: '35' }],
  },
  {
    email: ['required', 'email'],
    shippingAddress: ev.hasOne(addressSchema),
    previousAddresses: [ev.hasMany(addressSchema)],
  },
);

// errors =>
// {
//   'shippingAddress.city': ['Required'],
//   'previousAddresses[0].planet': ['Required'],
// }
```

# Custom rules

A custom rule is a function. Put it into the field's list, or register it by name in the constructor, so the schema stays data. A registered rule takes arguments like a built-in one: `['minimumAge', 18]`.

```ts
import ElegantValidator, { defaultMessagesEn, type Validator } from 'elegant-validator';

const minimumAge: Validator = ({ value, params }) => {
  const minAge = Number(params[0]);
  if (typeof value === 'number' && value < minAge) {
    return { key: 'age.tooYoung', params: { n: minAge } };
  }
  return undefined;
};

const messages = Object.assign({}, defaultMessagesEn, { 'age.tooYoung': 'Must be %{n} or older' });
const ev = new ElegantValidator({ minimumAge }, messages);

const { errorsArray } = await ev.isValid(
  { age: 16, nickname: 'root' },
  {
    age: ['required', ['minimumAge', 18]],
    nickname: ['required', ({ value }) => (value === 'root' ? 'This nickname is reserved' : undefined)],
  },
);

// errorsArray =>
// [
//   { field: 'age', key: 'age.tooYoung', params: { n: 18 }, message: 'Must be 18 or older' },
//   { field: 'nickname', key: 'This nickname is reserved', message: 'This nickname is reserved' },
// ]
```

A rule may be `async`. Rules run one after another, in the order of the schema.

## Input arguments

A rule receives one object:

| Argument | Type | Meaning |
| --- | --- | --- |
| `value` | `unknown` | the value of the field being checked |
| `params` | `unknown[]` | the rule's arguments: `[18]` for `['minimumAge', 18]`, `['18']` for `'minimumAge:18'` |
| `resource` | `unknown` | the object that holds the field: the form itself, or the nested object inside `each` / `object` |
| `rootResource` | `unknown` | the whole data passed to `isValid` |
| `fieldName` | `string` | the field name: `name` inside a nested object, `tags[2]` for an item of `['each', rules]` |
| `itemIndex` | `number \| null` | the index of the item in the nearest list, `null` outside lists |
| `context` | `Record<string, unknown>` | the third argument of `isValid`, as given (`{}` when omitted) |
| `message` | `string \| function \| undefined` | the object form's `message` |
| `t` | `(key, params?) => string` | the same as `ev.t` |

The validator never changes `data`, the schema or `context`.

## Return value

| Return | Result |
| --- | --- |
| `undefined` or `null` | the value passed |
| a string | one error; the string is the key. Its message comes from `messages`; without one, the string itself is the message, so a rule may return ready text |
| `{ key, params }` | one error with params for the message |
| an array of `{ field, key, params?, message? }` | errors on any fields, such as `period.to`; an item without `message` gets one from `messages` |

Any other result (`true`, `false`, `0`, an object without `key`) is a programming error: `isValid` rejects with `Rule in field "<field>" returned an unsupported result`.

Inside a nested object, `fieldName` is the field's own name and the returned `field` gets the path prefix of the parents.

```ts
import ElegantValidator, { type Validator } from 'elegant-validator';

const periodInOrder: Validator = ({ value, fieldName }) => {
  const isPeriod = typeof value === 'object' && value !== null && 'from' in value && 'to' in value;
  if (isPeriod && Number(value.to) < Number(value.from)) {
    return [{ field: `${fieldName}.to`, key: 'period.order', message: 'Must be after the start' }];
  }
  return undefined;
};

const ev = new ElegantValidator({ periodInOrder });

const { errors } = await ev.isValid(
  { trip: { period: { from: 20, to: 10 } } },
  { trip: [['object', { period: 'periodInOrder' }]] },
);

// errors => { 'trip.period.to': ['Must be after the start'] }
```

## Message of an error

1. The object form's `message`, when given.
2. Otherwise `messages[key]`, formatted with `params`.
3. Otherwise the key itself.

The object form's `key` replaces the key the rule returned; the params stay.

# Database rules

Three factories build rules that look records up. The library never connects to a database: you pass a lookup that uses your own client (pg, Prisma, Knex, a repository), and the factory does the checks around it. It skips empty values, rejects a value of the wrong type before the lookup runs, so the database never sees `'abc'` or `-1` as an id, and turns the lookup's answer into field errors. Register the result by name, so the schema stays data:

```ts
import ElegantValidator, {
  existingIdValidator,
  existingIdsValidator,
  uniqueValidator,
} from 'elegant-validator';

// carriers and sites are your repositories
const ev = new ElegantValidator({
  carrierBusinessIdFree: uniqueValidator((businessId) => carriers.findIdByBusinessId(businessId)),
  carrierExists: existingIdValidator((id) => carriers.findById(id)),
  sitesExist: existingIdsValidator((ids) => sites.listExistingIds(ids)),
});

// carrier 7 exists and owns businessId 'DE-100'; carrier 9 does not exist; sites 1 and 2 exist
const body = { businessId: 'DE-100', parentCarrierId: 9, siteIds: [1, 5, 2, 5] };
const schema = {
  businessId: ['required', 'carrierBusinessIdFree'],
  parentCarrierId: ['carrierExists'],
  siteIds: [['arrayLength', 1, 100], 'sitesExist'],
} as const;

const created = await ev.isValid(body, schema);
// created.errorsArray =>
// [
//   { field: 'businessId', key: 'taken', message: 'Already taken' },
//   { field: 'parentCarrierId', key: 'notFound', message: 'Not found' },
//   { field: 'siteIds[1]', key: 'notFound', message: 'Not found' },
//   { field: 'siteIds[3]', key: 'notFound', message: 'Not found' },
// ]

const edited = await ev.isValid(body, schema, { ownId: 7 });
// edited.errors =>
// {
//   parentCarrierId: ['Not found'],
//   'siteIds[1]': ['Not found'],
//   'siteIds[3]': ['Not found'],
// }
```

| Factory | Lookup you pass | Passes | Fails |
| --- | --- | --- | --- |
| `uniqueValidator(findOwnerId)` | `(value: string) => Promise<id \| null \| undefined>`: the id of the record that uses the value | an empty value; a free value (`null` / `undefined`); a value of the record being edited: `context.ownId` | `text` for a non-string, `taken` |
| `existingIdValidator(find)` | `(id: number) => Promise<object \| boolean \| null \| undefined>` | an empty value; an id for which `find` returns a record or `true` | `integer`, `min`, `max` for a value that is not an id (`find` is not called); `notFound` when `find` returns `null`, `undefined` or `false` |
| `existingIdsValidator(find)` | `(ids: number[]) => Promise<number[]>`: the ids that exist | an empty value; an empty list; a list of ids that all exist | `array` for a non-list; `integer`, `min`, `max` on `field[i]` for an item that is not an id (`find` is not called); `notFound` on every `field[i]` whose id `find` did not return |

- Without `context.ownId`, `uniqueValidator` treats the request as creating a record. The comparison is strict: `7` and `'7'` differ.
- `existingIdsValidator` calls `find` once, with the unique ids in the order they first appear: `[1, 5, 2]` above.
- An id is an integer from 1 to 2147483647.
- A field-specific key comes from the object form: `{ name: 'carrierExists', key: 'carrier.notFound' }`.
- `uniqueValidator` does not guarantee uniqueness when two requests write at the same time: keep a unique index in the database.
- A rule keeps the lookup it was created with. When your client lives for one request (a transaction, a tenant connection), create the `ElegantValidator` in that request.

# Stop at the first failing rule

By default every rule of a field runs, as in 1.x. With `bail: true`, a field stops at its first failing rule; other fields are still checked. Put slow database rules last, and they run only for values that passed the rules before them.

```ts
import ElegantValidator, { defaultMessagesEn } from 'elegant-validator';

const data = { email: 'a@b' };
const schema = { email: ['required', 'email', ['length', 7, 255]] } as const;

const all = await new ElegantValidator().isValid(data, schema);
// all.errors => { email: ['Invalid email', 'Minimum 7 symbols required'] }

const first = await new ElegantValidator(undefined, defaultMessagesEn, { bail: true }).isValid(data, schema);
// first.errors => { email: ['Invalid email'] }
```

# Errors

`isValid(data, schema, context?)` resolves to:

| Field | Type | Meaning |
| --- | --- | --- |
| `isValid` | `boolean` | `true` when no rule failed |
| `errors` | `Record<string, string[]>` | messages by field path, as in 1.x |
| `errorsArray` | `{ field, key, params?, message }[]` | every error in the order of the schema |
| `resource` | `unknown` | the data you passed |

A field path looks like `name`, `address.city`, `items[2].sku` or `tags[1]`. `key` is a stable message key, `params` holds its values (numbers stay numbers), and `message` is the text from `messages`. To translate on the client with your own i18n library, use `key` and `params` and ignore `message`.

# i18n

The second constructor argument is a map of message templates by key. The default is `defaultMessagesEn`; `defaultMessagesRu` is included too.

```ts
import ElegantValidator, { defaultMessagesRu } from 'elegant-validator';

const ev = new ElegantValidator(undefined, defaultMessagesRu);
const { errors } = await ev.isValid({ name: 'Al' }, { name: ['required', ['length', 3, 255]] });
// errors => { name: ['Нужно минимум 3 символ(ов)'] }

ev.t('length.max', { n: 255 }); // => 'Можно максимум 255 символ(ов)'
ev.t('order.closed'); // => 'order.closed'
ev.format('Hello, %{name}! %%{name} stays. %{missing} too.', { name: 'Ann' }); // => 'Hello, Ann! %{name} stays. %{missing} too.'
```

- `messages` is used as given, not merged with the defaults. To add your keys, merge the maps yourself: `Object.assign({}, defaultMessagesEn, appMessages)`.
- A template takes `%{name}` placeholders, filled from the error's `params`. `%%{name}` prints `%{name}`; a placeholder without a param stays as it is.
- `ev.t(key, params)` returns the formatted message, or the key when there is no template.
- `ev.format(template, params)` fills a template.

| Key | English |
| --- | --- |
| `required` | Required |
| `notAllowed` | Not allowed |
| `text` | Must be text |
| `length.min` | Minimum %{n} symbols required |
| `length.max` | Maximum %{n} symbols |
| `email` | Invalid email |
| `matches` | Invalid format |
| `integer` | Must be a whole number |
| `min` | Must be at least %{n} |
| `max` | Must be at most %{n} |
| `number` | Must be a number |
| `isNumeric` | Must be a number |
| `boolean` | Must be yes or no |
| `oneOf` | Must be one of: %{values} |
| `array` | Must be a list |
| `arrayLength.min` | Minimum %{n} item(s) required |
| `arrayLength.max` | Maximum %{n} item(s) allowed |
| `duplicate` | Duplicate value |
| `object` | Invalid data |
| `taken` | Already taken |
| `notFound` | Not found |

# TypeScript

The rule names come from the built-in rules and the keys of the first constructor argument. A schema written in the `isValid` call is checked against them:

```ts
import ElegantValidator, { existingIdValidator, type Schema } from 'elegant-validator';

const ev = new ElegantValidator({
  carrierExists: existingIdValidator(async (id) => id === 3),
});

await ev.isValid({ carrierId: 3 }, { carrierId: ['required', 'carrierExists'] });

// compile errors:
// ev.isValid(data, { email: ['requird'] })                 a typo in a built-in name
// ev.isValid(data, { carrierId: ['carrierExist'] })        a typo in a registered name
// ev.isValid(data, { email: ['length', 7, 255] })          a rule with arguments outside the list

const carrierSchema: Schema<'carrierExists'> = { carrierId: ['required', 'carrierExists'] };
const addressSchema = { city: ['required', ['length', 2, 100]] } as const;
```

- A schema in its own variable needs `Schema<'customName' | ...>` (or `Schema` without custom rules) or `as const`; otherwise TypeScript widens its arrays to `string[]`.
- A schema parsed from JSON is not checked at compile time: `JSON.parse(text) as Schema`. An unknown name makes `isValid` reject when it runs.
- Arguments of custom rules are not typed: `params` is `unknown[]`.
- Describe the `context` argument with a `type`, not an `interface`: an interface has no index signature, so TypeScript does not accept it as `Record<string, unknown>`.
- Exported types: `Schema`, `RuleSpec`, `Validator`, `ValidatorArgs`, `RuleResult`, `ValidationError`, `ValidationResult`, `Options`.

# Other methods

- `ev.getTouchedFromSchema(schema)` returns `{ [field]: true }` for every top-level field of the schema, to mark a whole form as touched in the UI.
- `ev.hasMany(schema)`, `ev.hasOne(schema)`: see [hasMany and hasOne](#hasmany-and-hasone).
- `ev.t(key, params)`, `ev.format(template, params)`: see [i18n](#i18n).

# Changes from 1.1

- The package is an ES module in TypeScript and needs Node.js 22 or newer. Import it with `import ElegantValidator from 'elegant-validator'`. Deep imports such as `elegant-validator/src/defaultValidators` are gone. From CommonJS (Node.js 22.12 or newer): `require('elegant-validator').default`.
- Built-in rules are always registered: `new ElegantValidator()` works without arguments. Custom validators add rules or replace built-in ones by name. Messages default to `defaultMessagesEn`; `defaultMessagesEn` and `defaultMessagesRu` are named exports.
- Rules with arguments have a tuple form, `['length', 7, 255]`. The string form `'length:7:255'` still works.
- `required` passes `false` and `NaN` (1.x failed them) and fails a string of only whitespace (1.x passed it). For a checkbox that must be ticked, use `['oneOf', true]`.
- Every rule except `required` and `absent` passes an empty value. In 1.x, `'length:3:255'` and `email` failed an empty value too, so an empty required field showed two messages. Add `required` to the fields that must be filled.
- `email` is stricter: `local@domain.tld`, at most 254 characters. 1.x checked only for `@`.
- `length` checks strings only: a value that is not a string gets `text` (1.x counted the items of a list; use `arrayLength` for lists). It counts characters as Unicode code points, so `'😀😀'` has 2 characters; 1.x counted 4 UTF-16 units.
- `arrayLength` passes an empty value (1.x gave `arrayLength.min`, or threw on `null`) and gives `array` for a value that is not a list.
- `hasMany` gives `array` for a value that is not a list, `hasOne` gives `object` for a value that is not an object; both pass an empty value.
- `errorsArray` items carry `key` and `params` besides `field` and `message`. Params keep numbers: `{ n: 3 }` for `'length:3:255'` too. Default message texts changed: `Invalid` became `Invalid email`, `Must be a number` and so on.
- A rule may return `{ key, params }`. Any other result besides `undefined`, `null`, a string, `{ key }` or an array makes `isValid` reject; 1.x ignored it. A function rule's `.message` property is no longer read: use the object form's `message`.
- Fields are read from the data's own properties, so class getters and inherited properties are not seen; 1.x read `data[field]`.
- The validator never changes `context`. `rootResource` and `itemIndex` are rule arguments now; 1.x put them into `context`.
- `format` keeps a placeholder without a param; 1.x printed `undefined`. `t` returns the key when there is no template; 1.x threw.
- An unknown name in any rule form makes `isValid` reject with `Unknown rule "<name>" in field "<field>"`.
- `getValueFromPath` is removed (it did not work in 1.x). `isValidField`, `parseValidator` and `getErrorMessage` are internal.
- The 1.x types (`TValidator`, `TValidatorResult`, ...) are replaced by the types listed in [TypeScript](#typescript).
- New: the `bail` option; the rules `absent`, `text`, `matches`, `integer`, `id`, `number`, `boolean`, `oneOf`, `distinct`, `each` and `object`; the database rule factories.

Version 2.x had a different, function-based API; it is discontinued, and 1.2 continues the 1.x API.
