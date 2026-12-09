import * as errorKey from './error-key.js';
import type { BuiltInKey, ValidationError } from './types.js';
import { isJsonObject, ownValueOf } from './value-shape.js';

type MessageParams = Readonly<Record<string, string | number>>;

type Messages = Readonly<Record<string, string>>;

type MessageTree = Readonly<Record<string, unknown>>;

type BuiltInMessages = Readonly<Record<BuiltInKey, string>>;

const PLACEHOLDER = /(%?)%\{([^}]+)\}/g;

const ESCAPE_MARK = '%';

const KEY_SEPARATOR = '.';

export const format = (template: string, params: MessageParams = {}): string =>
  template.replace(
    PLACEHOLDER,
    (placeholder: string, escapeMark: string, name: string) => {
      if (escapeMark === ESCAPE_MARK) {
        return `%{${name}}`;
      }
      if (!Object.hasOwn(params, name)) {
        return placeholder;
      }
      return String(params[name]);
    },
  );

const nestedTemplateOf = (messages: MessageTree, key: string): unknown => {
  let node: unknown = messages;
  for (const segment of key.split(KEY_SEPARATOR)) {
    if (!isJsonObject(node)) {
      return undefined;
    }
    node = ownValueOf(node, segment);
  }
  return node;
};

const templateOf = (messages: MessageTree, key: string): unknown => {
  const flatTemplate = ownValueOf(messages, key);
  if (typeof flatTemplate === 'string') {
    return flatTemplate;
  }
  return nestedTemplateOf(messages, key);
};

const hasMissingParam = (
  template: string,
  params: MessageParams = {},
): boolean => {
  for (const [, escapeMark, name] of template.matchAll(PLACEHOLDER)) {
    const isEscaped = escapeMark === ESCAPE_MARK;
    const hasParam = name !== undefined && Object.hasOwn(params, name);
    if (!isEscaped && !hasParam) {
      return true;
    }
  }
  return false;
};

export const translate = (
  error: ValidationError,
  messages: MessageTree,
  fallback: string,
): string => {
  const template = templateOf(messages, error.key);
  if (typeof template !== 'string') {
    return fallback;
  }
  if (hasMissingParam(template, error.params)) {
    return fallback;
  }
  return format(template, error.params);
};

export const messagesEn: Messages = {
  [errorKey.REQUIRED]: 'Required',
  [errorKey.NOT_ALLOWED]: 'Not allowed',
  [errorKey.TEXT]: 'Must be text',
  [errorKey.LENGTH_MIN]: 'Minimum %{min} symbols required',
  [errorKey.LENGTH_MAX]: 'Maximum %{max} symbols',
  [errorKey.EMAIL]: 'Invalid email',
  [errorKey.INTEGER]: 'Must be a whole number',
  [errorKey.MIN]: 'Must be at least %{min}',
  [errorKey.MAX]: 'Must be at most %{max}',
  [errorKey.NUMBER]: 'Must be a number',
  [errorKey.BOOLEAN]: 'Must be yes or no',
  [errorKey.ONE_OF]: 'Must be one of: %{values}',
  [errorKey.ARRAY]: 'Must be a list',
  [errorKey.ARRAY_LENGTH_MIN]: 'Minimum %{min} item(s) required',
  [errorKey.ARRAY_LENGTH_MAX]: 'Maximum %{max} item(s) allowed',
  [errorKey.OBJECT]: 'Invalid data',
  [errorKey.DUPLICATE]: 'Duplicate value',
} satisfies BuiltInMessages;

export const messagesRu: Messages = {
  [errorKey.REQUIRED]: 'Обязательно',
  [errorKey.NOT_ALLOWED]: 'Не допускается',
  [errorKey.TEXT]: 'Должно быть текстом',
  [errorKey.LENGTH_MIN]: 'Нужно минимум %{min} символ(ов)',
  [errorKey.LENGTH_MAX]: 'Можно максимум %{max} символ(ов)',
  [errorKey.EMAIL]: 'Не похоже на е-мейл',
  [errorKey.INTEGER]: 'Должно быть целым числом',
  [errorKey.MIN]: 'Должно быть не меньше %{min}',
  [errorKey.MAX]: 'Должно быть не больше %{max}',
  [errorKey.NUMBER]: 'Не похоже на число',
  [errorKey.BOOLEAN]: 'Должно быть да или нет',
  [errorKey.ONE_OF]: 'Допустимые значения: %{values}',
  [errorKey.ARRAY]: 'Должно быть списком',
  [errorKey.ARRAY_LENGTH_MIN]: 'Нужно минимум %{min} элемент(ов)',
  [errorKey.ARRAY_LENGTH_MAX]: 'Можно максимум %{max} элемент(ов)',
  [errorKey.OBJECT]: 'Неверный формат данных',
  [errorKey.DUPLICATE]: 'Значение повторяется',
} satisfies BuiltInMessages;
