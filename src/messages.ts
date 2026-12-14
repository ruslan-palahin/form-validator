import type { Messages } from './types.js';

type BuiltInErrorKey =
  | 'required'
  | 'notAllowed'
  | 'text'
  | 'length.min'
  | 'length.max'
  | 'email'
  | 'matches'
  | 'integer'
  | 'min'
  | 'max'
  | 'number'
  | 'isNumeric'
  | 'boolean'
  | 'oneOf'
  | 'array'
  | 'arrayLength.min'
  | 'arrayLength.max'
  | 'duplicate'
  | 'object'
  | 'taken'
  | 'notFound';

export const defaultMessagesEn: Readonly<Messages> = {
  required: 'Required',
  notAllowed: 'Not allowed',
  text: 'Must be text',
  'length.min': 'Minimum %{n} symbols required',
  'length.max': 'Maximum %{n} symbols',
  email: 'Invalid email',
  matches: 'Invalid format',
  integer: 'Must be a whole number',
  min: 'Must be at least %{n}',
  max: 'Must be at most %{n}',
  number: 'Must be a number',
  isNumeric: 'Must be a number',
  boolean: 'Must be yes or no',
  oneOf: 'Must be one of: %{values}',
  array: 'Must be a list',
  'arrayLength.min': 'Minimum %{n} item(s) required',
  'arrayLength.max': 'Maximum %{n} item(s) allowed',
  duplicate: 'Duplicate value',
  object: 'Invalid data',
  taken: 'Already taken',
  notFound: 'Not found',
} satisfies Record<BuiltInErrorKey, string>;

export const defaultMessagesRu: Readonly<Messages> = {
  required: 'Обязательно',
  notAllowed: 'Не допускается',
  text: 'Должно быть текстом',
  'length.min': 'Нужно минимум %{n} символ(ов)',
  'length.max': 'Можно максимум %{n} символ(ов)',
  email: 'Не похоже на е-мейл',
  matches: 'Неверный формат',
  integer: 'Должно быть целым числом',
  min: 'Должно быть не меньше %{n}',
  max: 'Должно быть не больше %{n}',
  number: 'Не похоже на число',
  isNumeric: 'Не похоже на число',
  boolean: 'Должно быть да или нет',
  oneOf: 'Допустимые значения: %{values}',
  array: 'Должно быть списком',
  'arrayLength.min': 'Нужно минимум %{n} элемент(ов)',
  'arrayLength.max': 'Можно максимум %{n} элемент(ов)',
  duplicate: 'Значение повторяется',
  object: 'Неверный формат данных',
  taken: 'Уже занято',
  notFound: 'Не найдено',
} satisfies Record<BuiltInErrorKey, string>;
