export type MessageParams = Record<string, string | number>;

export type Messages = Record<string, string>;

export type Context = Record<string, unknown>;

export type Options = { bail?: boolean };

export type ValidationError = {
  field: string;
  key: string;
  params?: MessageParams;
  message: string;
};

export type ValidationResult = {
  isValid: boolean;
  errors: Record<string, string[]>;
  errorsArray: ValidationError[];
  resource: unknown;
};

export type RuleError = { key: string; params?: MessageParams };

export type FieldError = {
  field: string;
  key: string;
  params?: MessageParams;
  message?: string;
};

export type RuleResult = string | RuleError | FieldError[] | null | undefined;

export type RuleMessage = string | ((args: ValidatorArgs) => string);

export type ValidatorArgs = {
  value: unknown;
  params: unknown[];
  resource: unknown;
  rootResource: unknown;
  fieldName: string;
  itemIndex: number | null;
  context: Context;
  message: RuleMessage | undefined;
  t: (key: string, params?: MessageParams) => string;
};

export type Validator = (
  args: ValidatorArgs,
) => RuleResult | Promise<RuleResult>;

type NoArgumentRuleName =
  | 'required'
  | 'absent'
  | 'text'
  | 'email'
  | 'integer'
  | 'id'
  | 'number'
  | 'isNumeric'
  | 'boolean'
  | 'distinct';

export type BuiltInRuleName =
  | NoArgumentRuleName
  | 'length'
  | 'matches'
  | 'oneOf'
  | 'arrayLength';

type BuiltInTuple<Name extends string> =
  | readonly [NoArgumentRuleName]
  | readonly ['length', number, number?]
  | readonly ['arrayLength', number, number?]
  | readonly ['integer', number?, number?]
  | readonly ['number', number?, number?]
  | readonly ['matches', string, string?]
  | readonly ['oneOf', ...(string | number | boolean)[]]
  | readonly ['distinct', string?]
  | readonly ['each', Schema<Name> | readonly RuleSpec<Name>[]]
  | readonly ['object', Schema<Name>];

type RuleObject<Name extends string> = {
  name: BuiltInRuleName | Name;
  params?: readonly unknown[];
  message?: RuleMessage;
  key?: string;
};

type SingleRule<Name extends string> =
  | NoArgumentRuleName
  | Name
  | `${BuiltInRuleName | Name}:${string}`
  | RuleObject<Name>
  | Validator;

export type RuleSpec<Name extends string = never> =
  | SingleRule<Name>
  | BuiltInTuple<Name>
  | readonly [Name, ...unknown[]];

type FieldRules<Name extends string> =
  | SingleRule<Name>
  | readonly RuleSpec<Name>[];

export type Schema<Name extends string = never> = Record<
  string,
  FieldRules<Name>
>;
