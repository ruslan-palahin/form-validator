import type * as errorKey from './error-key.js';

export type ValidationError = {
  field: string;
  key: string;
  params?: Record<string, string | number>;
};

export type ValidationResult = {
  isValid: boolean;
  errors: ValidationError[];
};

export type FieldCheck = { value: unknown; field: string };

export type Rule = (
  check: FieldCheck,
) => ValidationError[] | Promise<ValidationError[]>;

export type Next<Value> = (
  value: Value,
  field: string,
) => ValidationError[] | Promise<ValidationError[]>;

export type Schema = Readonly<Record<string, readonly Rule[]>>;

export type JsonObject = Record<string, unknown>;

export type Bounds = { min?: number; max?: number };

export type EmailOptions = { allowEmpty?: boolean };

export type FindById = (id: number) => Promise<unknown>;

export type BuiltInKey = (typeof errorKey)[keyof typeof errorKey];
