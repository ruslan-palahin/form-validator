# TDD: elegant-validator 2.1

Status: Ready · 2026-12-09

## Review brief

**Польза.** Библиотека закрывает типовые задачи серверных форм, которые в 2.0 приходится писать руками:
- списки простых значений;
- повторы в списке;
- «значение не занято другой записью»;
- пакетная проверка существования id;
- свой ключ ошибки у любого правила;
- PATCH-семантика необязательных полей;
- перевод ключа ошибки в текст на клиенте.

Заодно исправлены подтверждённые баги 2.0 и защищён процесс публикации.

**До → после** (потребитель — код, вызывающий `schema.check`):

| Что | 2.0 | 2.1 |
|---|---|---|
| Список строк или id | `schema.each` принимает только объекты: ручной цикл | `schema.each(...rules)` проверяет каждый элемент |
| `false` от `existingId` | считается найденной записью | считается «не найдено» |
| `rule.integer()` без границ | пропускает `1e21` | только безопасные целые |
| `rule.length` | эмодзи считается за 2 символа | считает символы |
| `npm publish` | может уйти без сборки или со старым `dist` | перед публикацией идут typecheck, тесты и чистая сборка |

**Входит:**
- исправления 2.0;
- новые правила: `each(...rules)`, `unique`, `distinct`/`distinctBy`, `existingIds`, `withKey`, `nullish`, `ifFilled`, `i18n.translate`;
- приведение сигнатур к правилу «options первым, `next` последним»: `text` получает опции, `number` — границы, `oneOf` — числа, у `each` одно имя для списков любых элементов;
- метаданные пакета и readme под новый API.

**Не входит:**
- адаптер Standard Schema;
- вывод типов из схемы;
- экспорт в JSON Schema / OpenAPI;
- `integerText` / `booleanText` / `uuid`;
- новые словари;
- `rule.when`;
- раздел «почему elegant-validator» в readme;
- любые изменения RVL (владелец: «По проекту RVL пока оставляем так, как есть», 2026-12-09).

**Решение владельца (2026-12-09).** Выпуск называется 2.1, ломающие изменения допустимы: «Пользователей там всё равно нет, потому что 2.0 я зарелизил сегодня». Состав — вариант «a» из обсуждения 2026-12-09: исправления, пункты 1–8, метаданные пакета и окно ломающих изменений (единые сигнатуры, `oneOf` с числами, одно имя `each`); без Standard Schema.

**Главный компромисс.** 2.1 ломает API 2.0 в нескольких местах (`each`, `optional`, `text`, `isJsonObject`, третий параметр `check`, ключ ошибки для `null` в списке объектов). Это нарушает semver ради того, чтобы не выпускать 3.0 через день после 2.0. Readme явно перечисляет ломающие изменения.

## Behavior and acceptance

| ID | Сценарий | Обязательный результат | Проверка |
|---|---|---|---|
| AC-01 | `existingId(find, 'x.notFound')`, `find` возвращает `false` / `null` / `undefined` / `true` / объект | `false`, `null`, `undefined` → `[{ field, key: 'x.notFound' }]`; `true` и объект → `[]` | R1 |
| AC-02 | `rule.integer()` с `2**53` или `1e21`; `rule.id()` с `1e21` | `validator.integer`; `Number.MAX_SAFE_INTEGER` проходит; у `id` — `validator.max`, `{ max: 2147483647 }`, как в 2.0 | R2 |
| AC-03 | `rule.length({ max: 3 })` с `'😀😀😀'` и с `'abcd'` | `[]`; `validator.length.max`, `{ max: 3 }` | R3 |
| AC-04 | Один экземпляр `rule.matches(/a/y, 'k')`: дважды подряд с `'a'`, затем с `'ba'`; у регулярки вызывающего `lastIndex = 5` | `[]`, `[]`, `[{ field, key: 'k' }]`; `lastIndex` регулярки вызывающего остаётся 5 | R4 |
| AC-05 | `schema.check(x, fields)`, где `x` — `new Date()`, `new Map()` или `[]` | `[{ field: 'general', key: 'validator.object' }]`; `Object.create(null)` с полями проверяется как обычный объект | S1 |
| AC-06 | `tags: [schema.each(rule.text())]` с `['a', 7, '']` | `tags[1]` → `validator.text`, `tags[2]` → `validator.required`; отсутствие → `validator.required`; не массив → `validator.array` | S2 |
| AC-07 | `items: [schema.each(schema.object({ name: [rule.text()] }))]` с `[{ name: 'A' }, {}]` и с `[null]` | `items[1].name` → `validator.required`; `items[0]` → `validator.required` (в 2.0 было `validator.object`) | S3 |
| AC-08 | `rule.unique(findOwnerId, 'x.taken', ownId)` | свободно или занято `ownId` → `[]`; занято другим → `x.taken`; не строка → `validator.text`; `''` или пробелы → `validator.required`, `findOwnerId` не вызван | R5 |
| AC-09 | `rule.distinct()` с `[1, 2, 1, 1]`; `distinct({ ignoreCase: true })` с `['A', 'a']`; `distinctBy('code')` с `[{ code: 'X' }, { code: 'X' }, {}]` | ошибки `validator.duplicate` на `[2]` и `[3]`; на `[1]`; на `items[1].code`, элемент без `code` пропущен | R6 |
| AC-10 | `rule.existingIds(find, 'x.notFound')` с `[3, 5, 3, 9]`, `find` → `[3, 9]`; с `[3, 5, 5]`, `find` → `[3]` | `find` вызван один раз с `[3, 5, 9]`, ошибка `x.notFound` на `[1]`; ошибки на `[1]` и `[2]` | R7 |
| AC-11 | `existingIds` с `[3, 0]` и с `[]` | `[1]` → `validator.min`, `{ min: 1 }`, `find` не вызван; `[]` → `[]`, `find` не вызван | R7 |
| AC-12 | `rule.withKey('name.long', rule.length({ max: 3 }))` с `'abcd'`; `withKey` над своим правилом, возвращающим две замороженные ошибки | `[{ field, key: 'name.long', params: { max: 3 } }]`; обе ошибки с новым ключом в новых объектах, повторный вызов исходного правила возвращает его прежние ключи | R8 |
| AC-13 | Обёртки присутствия на значениях `undefined`, `null`, `''`, `'  '`, `'x'` | по таблице в разделе «Обёртки присутствия» | R9 |
| AC-14 | `rule.text()` с `'   '`; `text({ allowEmpty: true })` с `''` и `'  '`; `text({}, next)`; `text(fn)` в форме 2.0 | `validator.required`; `[]` без вызова `next`; `next` получает строку; `TypeError` при создании правила | R10 |
| AC-15 | `rule.email()` со строкой из 255 символов и с `'  '`; `email({ allowEmpty: true })` с `''` и с 255 пробелами | `validator.length.max`, `{ max: 254 }`; `validator.email`; `[]`; `validator.length.max`, `{ max: 254 }` | R11 |
| AC-16 | `rule.number({ min: 0 })` с `-1`; `rule.oneOf([1, 2])` с `2` и `'2'` | `validator.min`, `{ min: 0 }`; `[]`; `validator.oneOf`, `{ values: '1, 2' }` | R12 |
| AC-17 | `i18n.translate` с плоским и вложенным словарём, без ключа, без параметра | готовый текст; при отсутствии ключа или параметра — `fallback` | I1, I2 |
| AC-18 | `schema.check` с полем из 200 000 чисел под `each(rule.text())`; элемент вложенного списка, дающий 200 000 ошибок | 200 000 ошибок без `RangeError` в обоих случаях | S4 |
| AC-19 | Глубоко замороженный вход проходит все новые правила | без исключения; ни один аргумент не изменён | S5 |
| AC-20 | `npm publish`; потребитель собранного пакета | сначала `typecheck`, `test`, сборка; удалённый исходник не остаётся в `dist`; в пакете `dist`, `LICENSE`, `readme.md`, `package.json`; импорт четырёх новых типов из `elegant-validator` компилируется, точка входа запускается на Node 22 | ручная проверка в «Delivery» |

## Design and contracts

### Required

- **Сигнатуры.** Первый параметр правила — его опции, типизированный `next(value, field)` — всегда последний.
- **Ключи ошибок.** Новый встроенный ключ — `errorKey.DUPLICATE = 'validator.duplicate'`. Других новых встроенных ключей нет. `unique`, `existingId` и `existingIds` берут ключ от вызывающего, потому что «занято» и «не найдено» — понятия предметной области.
- **Инварианты 2.0 сохраняются:**
  - ошибки имеют вид `{ field, key, params? }`;
  - правила одного поля останавливаются на первом неуспешном правиле, и в результат попадают все ошибки этого правила;
  - асинхронное правило не вызывается, если раньше упало правило того же поля;
  - вход не изменяется;
  - результаты — новые массивы.
- **Порядок.** Элементы списка проверяются последовательно, в порядке индексов.

### Изменения публичного API

| API | 2.0 | 2.1 |
|---|---|---|
| `rule.text` | `text(next?)`; `'   '` проходит | `text(options?: { allowEmpty?: boolean }, next?)`. `''` и строка из одних пробелов дают `validator.required`; с `allowEmpty` — `[]` без вызова `next`. Функция первым аргументом (форма 2.0) → `TypeError` при создании правила, чтобы проверка не отключилась молча |
| `rule.length` | `value.length` (UTF-16) | число Unicode-символов (code points), как `char_length` в PostgreSQL |
| `rule.matches` | убирает флаги `g` и `y` | убирает только `g`. На своей копии регулярки `lastIndex` сбрасывается в 0 перед каждой проверкой |
| `rule.email` | без ограничения длины | `email(options?)`: отсутствие → `required`, не строка → `text`, `''` → `[]` с `allowEmpty`, иначе `required`; больше 254 символов (code points) → `length.max {max: 254}`; затем шаблон → `email`. Строка из пробелов пустой не считается. Лимит защищает колонку на 254 символа, байтовый лимит SMTP не обещается |
| `rule.integer` | `Number.isInteger` | порядок: целое (`Number.isInteger`) → границы → `Number.isSafeInteger`. Небезопасное целое в границах → `validator.integer`. Правила с границами (`id`, `idText`, `unixTime`, `existingId`) для `1e21` по-прежнему дают `validator.max` |
| `rule.number` | `number()` | `number(bounds?)` → `validator.min` / `validator.max` |
| `rule.oneOf` | только строки | `oneOf(values: readonly (string \| number)[])`, строгое равенство; `params.values` — значения через `', '` |
| `rule.optional` | пропускает `undefined` и `null` | пропускает только `undefined` (как в zod) |
| `rule.nullish` | — | пропускает `undefined` и `null` (это поведение `optional` в 2.0) |
| `rule.ifFilled` | — | пропускает `undefined`, `null` и строку из пробелов или пустую |
| `rule.existingId` | «не найдено» = `null` / `undefined`; `FindById` возвращает `Promise<unknown>` | «не найдено» = `null` / `undefined` / `false`; `FindById = (id: number) => Promise<object \| boolean \| null \| undefined>` |
| `rule.existingIds` | — | `existingIds(find: FindExistingIds, notFoundKey: string)` |
| `rule.unique` | — | `unique(findOwnerId: FindOwnerId, takenKey: string, ownId: string \| number \| null)` |
| `rule.distinct` / `distinctBy` | — | `distinct(options?: { ignoreCase?: boolean })`; `distinctBy(property: string, options?)` |
| `rule.withKey` | — | `withKey(key: string, ...rules: Rule[])` |
| `schema.each` | `each(fields)` для объектов | `each(...rules)` для каждого элемента. Список объектов пишется как `schema.each(schema.object(fields))`; `null` в таком списке даёт `validator.required` вместо `validator.object` |
| `schema.check` | `check(input, fields, parent?)` | `check(input, fields)`. Путь родителя уходит во внутреннюю функцию |
| `schema.isJsonObject` | любой объект, кроме массива | только простой объект: прототип `Object.prototype` или `null`. Используется и как корневая проверка `check` |
| `i18n.translate` | — | `translate(error: ValidationError, messages: Readonly<Record<string, unknown>>, fallback: string): string` |
| `errorKey.DUPLICATE` | — | `'validator.duplicate'`, тексты в `messagesEn` и `messagesRu` |

Новые экспортируемые типы:
- `TextOptions = { allowEmpty?: boolean }`
- `DistinctOptions = { ignoreCase?: boolean }`
- `FindExistingIds = (ids: readonly number[]) => Promise<readonly number[]>` — возвращает те id, которые существуют
- `FindOwnerId = (value: string) => Promise<string | number | null | undefined>`

### Семантика новых правил

- **`schema.each(...rules)`.**
  - Отсутствие → `validator.required`, не массив → `validator.array`.
  - Для элемента `i` правила запускаются с полем `` `${field}[${i}]` `` до первого неуспешного правила этого элемента. Ошибки всех элементов собираются вместе.
  - Размер списка проверяет `rule.array({ min, max })`, его ставят перед `each`.
- **`rule.unique`.**
  - Значение проверяется как в `text()`.
  - Затем `ownerId = await findOwnerId(value)`. Если `ownerId` равен `null` или `undefined` либо `ownerId === ownId`, результат `[]`. Иначе `[{ field, key: takenKey }]`.
  - Сравнение строгое: типы `ownId` и результата `findOwnerId` должны совпадать.
  - Уникальность при одновременных записях не гарантируется. Её обеспечивает уникальный индекс в базе; readme говорит об этом прямо.
- **`rule.distinct` / `distinctBy`.**
  - Отсутствие → `validator.required`, не массив → `validator.array`.
  - Сравниваются только строки, числа и булевы значения, строго. С `ignoreCase` строки сравниваются через `toLowerCase()`.
  - Ошибку получает каждый элемент, равный более раннему, на поле `` `${field}[${i}]` ``; у `distinctBy` — `` `${field}[${i}].${property}` ``.
  - Не простые значения пропускаются: у `distinct` это объекты, массивы, `null`; у `distinctBy` — элементы не-объекты и объекты без значения свойства.
- **`rule.existingIds`.**
  - Отсутствие → `validator.required`, не массив → `validator.array`.
  - Каждый элемент проверяется как `rule.id()`. Если хоть один не прошёл, возвращаются ошибки элементов и `find` не вызывается.
  - Пустой массив → `[]`, `find` не вызывается.
  - Иначе `find` вызывается один раз с уникальными id в порядке первого появления. Каждый индекс, чей id не вернулся, получает `{ field[i], notFoundKey }`. Повтор отсутствующего id даёт ошибку на каждом его индексе.
- **`rule.withKey(key, ...rules)`.** Запускает `rules` до первого неуспешного правила. Для каждой ошибки этого правила создаётся новый объект с тем же `field`, переданным `key` и теми же `params`. Объекты ошибок обёрнутого правила не меняются.
- **`i18n.translate`.**
  - Шаблон ищется так: сначала строковое значение по ключу целиком (`messages['validator.required']`), иначе путь по сегментам ключа во вложенных объектах (`messages.validator.required`).
  - Возвращается `fallback`, если: шаблон не найден; найденное значение — не строка (например, функция-аксессор сгенерированных словарей); хотя бы один неэкранированный `%{name}` не имеет параметра.
  - Иначе возвращается `format(template, error.params)`.
  - `format` не меняется: неизвестный плейсхолдер он по-прежнему оставляет как есть.

**Ограничение `distinct`.** `distinct` — отдельное правило поля. Поэтому в цепочке `[schema.each(rule.id()), rule.distinct()]` повтор не будет найден, пока у элементов есть ошибки: пользователь увидит его после исправления (Codex, 2026-12-09, пример `[1, 1, 0]`). Это принятое упрощение.

### Обёртки присутствия

| Значение | `optional` | `nullable` | `nullish` | `ifFilled` |
|---|---|---|---|---|
| `undefined` | пропустить | проверить | пропустить | пропустить |
| `null` | проверить | пропустить | пропустить | пропустить |
| `''`, `'  '` | проверить | проверить | проверить | пропустить |
| `'x'` | проверить | проверить | проверить | проверить |

«Проверить» значит запустить обёрнутые правила до первого неуспешного.

### Recommended implementation

- Правила остаются в `src/rule.ts`, `each` и внутренняя функция с путём родителя — в `src/schema.ts`, `translate` — в `src/i18n.ts`, новый ключ — в `src/error-key.ts`. Новых файлов в `src/` нет.
- Ошибки собираются циклом `for ... of` с `push(error)`, а не через `push(...errors)` (AC-18).
- `existingIds` переиспользует `rule.id()` для элементов.
- `unique` переиспользует проверку `text()`.

### Пакет

- Новые и изменённые поля `package.json`:
  - `version: "2.1.0"`;
  - `engines.node: ">=22"` — на этой версии идут сборка и тесты (Vitest 5 требует 22.12+), более старые линии Node уже вне поддержки;
  - `sideEffects: false`;
  - `keywords` (validation, validator, schema, form, i18n, async, typescript, nestjs);
  - `repository`, `bugs`, `homepage` — на `github.com/ruslan-palahin/form-validator` (сейчас ведут на старое имя `ruslanpalagin`).
- Скрипты:
  - `build` перед `tsc` удаляет `dist`, кросс-платформенно через `node -e` и `fs.rmSync`;
  - `prepublishOnly`: `npm run typecheck && npm test && npm run build`.
- Новый файл `LICENSE` в корне: текст ISC, «Copyright (c) 2020–2026 Ruslan Palagin». Первый коммит сделан 2020-05-30.
- Readme:
  - таблица правил и примеры обновлены под 2.1;
  - описан `schema.isJsonObject`;
  - добавлен раздел о ломающих изменениях 2.0 → 2.1: всё, что помечено «2.0 → 2.1» в таблице API выше, включая `text(next)` → `text(options, next)`, новую семантику `optional`, ключ `validator.required` для `null` в списке объектов и `Number.isSafeInteger`;
  - в «Migrating from 1.x» добавлены три пропущенных отличия: `isNumeric` принимал числовые строки, а `rule.number` их отклоняет; `length:0:N` пропускал `null` и отсутствие поля — теперь `rule.nullish(rule.length({ max: N }))`, а `''` по-прежнему проходит `length({ min: 0 })`; параметры `{ n }` стали `{ min }` / `{ max }`.

## Database changes
N/A — no schema change.

## API endpoints
N/A — no API surface change.

## Scheduled work
N/A — no scheduled work.

## Environment variables
N/A — no new environment variables.

## Tests

### Unit (no DB)

Общее для всех строк: вход заморожен и не меняется, результат — новый массив.

`tests/rule.test.ts` — changed · модуль `rule`. Блоки `rule.optional` и `rule.text` меняются под новую семантику (2.0 ждал пропуска `null` и `'   '`); блок `rule.oneOf` получает числа.

| ID | Test | Scenario → observable result | Guards against |
|---|---|---|---|
| R1 | existingId treats false, null and undefined as not found | `find` → `false` / `null` / `undefined` → `notFoundKey`; объект или `true` → `[]` | Порт `exists(): Promise<boolean>` молча пропускает несуществующую запись, и в базу уходит битая ссылка |
| R2 | integer rejects unsafe integers and keeps bound keys of bounded rules | `integer()` с `2**53`, `1e21` → `validator.integer`; `MAX_SAFE_INTEGER` → `[]`; `id()` с `1e21` → `max {max:2147483647}` | Разобранное число за пределами точности проходит и записывается неверным, или `id` теряет параметр `max` в ошибке |
| R3 | length counts characters, not UTF-16 units | `'😀😀😀'` при `max: 3` → `[]`; `'abcd'` → `length.max {max:3}` | Эмодзи в имени отклоняются, хотя база их приняла бы |
| R4 | matches keeps the sticky flag and stays repeatable | один экземпляр `/a/y`: `'a'`, `'a'` → `[]`, `[]`; `'ba'` → `k`; `lastIndex = 5` у регулярки вызывающего не меняется | Флаг `y` выброшен и правило пропускает запрещённое, или без сброса `lastIndex` второй валидный ввод получает ошибку |
| R5 | unique passes for a free value and for the own record, fails for another owner | свободно → `[]`; занято `ownId` → `[]`; занято другим → `takenKey`; `'  '` → `required`, `findOwnerId` не вызван | Редактирование записи без смены значения ловит ошибку «занято», или пустое значение уходит в запрос к базе |
| R6 | distinct reports every repeated item | `[1,2,1,1]` → ошибки на `[2]` и `[3]`; `ignoreCase` `['A','a']` → `[1]`; `distinctBy('code')` → `items[1].code`, элемент без `code` пропущен | Повтор пропускается или отмечается не тот элемент, и пользователь правит не ту строку |
| R7 | existingIds makes one lookup and marks missing indexes | `[3,5,3,9]` → `find([3,5,9])` один раз, ошибка на `[1]`; `[3,5,5]` при `find` → `[3]` → ошибки на `[1]` и `[2]`; `[3,0]` → `[1] min`, `find` не вызван; `[]` → `find` не вызван | N+1 запросов к базе или запрос с невалидным id |
| R8 | withKey replaces the key in new error objects | `length({max:3})` с `'abcd'` → `{ field, key:'name.long', params:{max:3} }`; своё правило с двумя замороженными ошибками → обе с новым ключом, повторный вызов правила → прежние ключи | Свой ключ теряет `max`, или `withKey` меняет объекты ошибок чужого правила, и следующий запрос получает чужой ключ |
| R9 | presence wrappers skip exactly their values | по таблице «Обёртки присутствия», для каждой обёртки и значения | PATCH с `null` проходит без проверки, или пустое поле формы получает ошибку формата |
| R10 | text rejects blank strings unless allowEmpty and refuses the 2.0 signature | `'   '` → `required`; `allowEmpty`: `''`, `'  '` → `[]`, `next` не вызван; `next` получает строку; `text(fn)` → `TypeError` | Поле из одних пробелов считается заполненным, или код из 2.0 `text(async check)` молча перестаёт проверять занятость |
| R11 | email caps length before the pattern and treats only '' as empty | 255 символов → `length.max {max:254}`; `'  '` → `email`; `allowEmpty`: `''` → `[]`, 255 пробелов → `length.max {max:254}` | Сверхдлинная строка уходит в колонку на 254 символа, или `allowEmpty` пропускает строку из пробелов |
| R12 | number bounds and oneOf with numbers | `number({min:0})` с `-1` → `min {min:0}`; `oneOf([1,2])`: `2` → `[]`, `'2'` → `oneOf {values:'1, 2'}` | Строка `'2'` молча проходит как число, или граница числа не проверяется |

`tests/schema.test.ts` — changed · модуль `schema`. Все вызовы `each(fields)` (блоки `nested data`, `rules of one field`, `non-mutation`) переходят на `each(schema.object(...))`; тест «prefixes field paths with the given parent» удаляется вместе с публичным третьим параметром `check` — путь родителя покрывают S3 и существующие тесты `nested data`.

| ID | Test | Scenario → observable result | Guards against |
|---|---|---|---|
| S1 | check accepts only plain objects | `new Date()`, `new Map()`, `[]` → `[{general, validator.object}]`; `Object.create(null)` с полями проверяется | Схема из необязательных полей пропускает `Date` как валидное тело запроса |
| S2 | each runs rules on every plain item | `['a', 7, '']` → `tags[1] text`, `tags[2] required`; нет значения → `required`; не массив → `array` | Список строк проверяется как список объектов, и каждый элемент получает `validator.object` |
| S3 | each with object keeps nested paths | `[{name:'A'}, {}]` → `items[1].name required`; `[null]` → `items[0] required` | Ошибка вложенного поля приходит без индекса, и UI не знает, какую строку подсветить |
| S4 | many errors do not throw | через `schema.check`: поле из 200 000 чисел под `each(rule.text())` → 200 000 ошибок; `each(schema.each(rule.text()))` с одним элементом из 200 000 чисел → 200 000 ошибок | `RangeError` из `push(...errors)` в `check` или `each` превращает ответ с ошибками валидации в 500 |
| S5 | new rules never mutate a frozen input | глубоко замороженное тело через `each`, `distinct`, `existingIds`, `unique`, `withKey` → без исключений | Правило меняет пришедшие данные, и сервис получает не то, что прислал клиент |

`tests/i18n.test.ts` — changed · `i18n.translate`. В `failingChecks` блока `built-in messages` добавляется вызов `distinct()` с повтором: тест сверяет все ключи `errorKey` с реально выданными ошибками и без этого вызова упадёт на новом `validator.duplicate`.

| ID | Test | Scenario → observable result | Guards against |
|---|---|---|---|
| I1 | translate finds flat and nested templates | `{ 'validator.min': 'Min %{min}' }` и `{ validator: { min: 'Min %{min}' } }` с `{min:1}` → `'Min 1'` | Словарь в принятом у клиента формате не находится, и показывается общий текст |
| I2 | translate falls back on a missing key, a non-string leaf or a missing param | каждый случай → `fallback` | Пользователь видит `%{max}` или `undefined` вместо текста ошибки |

## Delivery and verification

Порядок работ:
1. Исправления 2.0 (AC-01…05, AC-18).
2. Изменения сигнатур и новые правила (AC-06…16, AC-19).
3. `i18n.translate` и ключ `validator.duplicate` (AC-17).
4. `package.json`, `LICENSE`, readme (AC-20).

Проверки из `/Users/dev/d/26/form-validator`:
- `npm run typecheck`
- `npm test`
- `npm run build`
- AC-20 вручную:
  1. создать `src/tmp-probe.ts`, собрать, удалить и собрать снова — в `dist` не должно остаться `tmp-probe.*`;
  2. `npm pack --dry-run` должен показать `dist/*.js`, `dist/*.d.ts`, `LICENSE`, `readme.md`, `package.json`;
  3. `npm publish --dry-run` должен сначала выполнить `prepublishOnly`;
  4. во временной папке на Node 22 установить архив из `npm pack`, скомпилировать файл с `import type { TextOptions, DistinctOptions, FindExistingIds, FindOwnerId } from 'elegant-validator'` и запустить `node -e "import('elegant-validator').then((m) => console.log(Object.keys(m)))"` — должны вывестись `errorKey`, `i18n`, `rule`, `schema`.

Публикует владелец (`npm publish --otp=…`). Коммиты, push и публикация не входят в эту работу.

**Риски:**
- Ломающие изменения в минорной версии. Тот, кто поставил `^2.0.0`, получит 2.1 автоматически. Смягчение: 2.0 опубликована в тот же день, пользователей нет (решение владельца выше), и readme перечисляет все изменения.
- `optional` теперь проверяет `null`. Кто полагался на старую семантику, должен заменить его на `nullish`.

## Sources and lifecycle

- Решения и состав — этот разговор, 2026-12-09:
  - выбор варианта и номера 2.1;
  - находки агентов и Codex, проверенные в коде;
  - «RVL пока оставляем».
- Текущее поведение:
  - `src/rule.ts` — `existingId`, `integer`, `length`, `matches`, `text`, `optional`, `oneOf`;
  - `src/schema.ts` — `check`, `each`;
  - `src/value-shape.ts` — `isJsonObject`;
  - `src/i18n.ts` — `format`;
  - `src/types.ts` — `FindById`;
  - `package.json`;
  - `readme.md` — разделы Rules, Nested data, Migrating from 1.x;
  - `tests/*.test.ts`.
- Базовая ревизия — коммит `7d455b8` (2.0.0).

После выпуска 2.1 документ становится историческим. Действующий контракт — readme и `src/*.ts`.
