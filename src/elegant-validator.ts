import { builtInValidators } from './built-in-validators.js';
import { defaultMessagesEn } from './messages.js';
import type {
  Context,
  FieldError,
  MessageParams,
  Messages,
  Options,
  RuleMessage,
  RuleResult,
  Schema,
  ValidationError,
  ValidationResult,
  Validator,
  ValidatorArgs,
} from './types.js';
import { isEmpty, isNonArrayObject, ownValueOf } from './value-checks.js';

type ParsedRule = {
  validator: Validator;
  params: unknown[];
  message: RuleMessage | undefined;
  key: string | undefined;
};

type Scope = {
  resource: unknown;
  rootResource: unknown;
  itemIndex: number | null;
  context: Context;
};

const PLACEHOLDER = /(%?)%\{([^}]+)\}/g;

const ESCAPE_MARK = '%';

const isValidatorFunction = (rule: unknown): rule is Validator =>
  typeof rule === 'function';

const isRuleMessage = (message: unknown): message is RuleMessage =>
  typeof message === 'string' || typeof message === 'function';

const paramsOf = (params: unknown): unknown[] => {
  if (Array.isArray(params)) {
    return params.slice();
  }
  return [];
};

const errorWithPrefix = (
  error: ValidationError,
  prefix: string,
): ValidationError => {
  const field = `${prefix}${error.field}`;
  if (error.params === undefined) {
    return { field, key: error.key, message: error.message };
  }
  return { field, key: error.key, params: error.params, message: error.message };
};

const copyOfError = (error: FieldError, message: string): ValidationError => {
  if (error.params === undefined) {
    return { field: error.field, key: error.key, message };
  }
  return { field: error.field, key: error.key, params: error.params, message };
};

export default class ElegantValidator<CustomRuleName extends string = never> {
  private readonly validators = new Map<string, Validator>();

  private readonly messages: Readonly<Messages>;

  private readonly shouldStopAtFirstFailure: boolean;

  constructor(
    customValidators?: Record<CustomRuleName, Validator>,
    messages: Readonly<Messages> = defaultMessagesEn,
    options: Options = {},
  ) {
    for (const [name, validator] of Object.entries(builtInValidators)) {
      this.validators.set(name, validator);
    }
    this.validators.set('each', (args) => this.checkEach(args));
    this.validators.set('object', (args) => this.checkObject(args));
    if (customValidators !== undefined) {
      for (const [name, validator] of Object.entries<Validator>(customValidators)) {
        this.validators.set(name, validator);
      }
    }
    this.messages = messages;
    this.shouldStopAtFirstFailure = options.bail === true;
  }

  async isValid(
    data: unknown,
    schema: Schema<CustomRuleName>,
    context?: Context,
  ): Promise<ValidationResult> {
    const scope: Scope = {
      resource: data,
      rootResource: data,
      itemIndex: null,
      context: context ?? {},
    };
    const errorsArray = await this.checkFields(schema, scope);
    const errors: Record<string, string[]> = {};
    for (const error of errorsArray) {
      const fieldMessages = Object.hasOwn(errors, error.field)
        ? errors[error.field]
        : undefined;
      if (fieldMessages === undefined) {
        errors[error.field] = [error.message];
      } else {
        fieldMessages.push(error.message);
      }
    }
    return {
      isValid: errorsArray.length === 0,
      errors,
      errorsArray,
      resource: data,
    };
  }

  t(key: string, params?: MessageParams): string {
    const template = ownValueOf(this.messages, key);
    if (typeof template !== 'string') {
      return key;
    }
    return this.format(template, params);
  }

  format(template: string, params: MessageParams = {}): string {
    return template.replace(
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
  }

  hasMany(schema: Schema<CustomRuleName>): Validator {
    return (args) => this.checkItems([['object', schema]], args);
  }

  hasOne(schema: Schema<CustomRuleName>): Validator {
    return (args) => this.checkNestedObject(schema, args);
  }

  getTouchedFromSchema(
    schema: Schema<CustomRuleName>,
  ): Record<string, boolean> {
    const touched: Record<string, boolean> = {};
    for (const fieldName of Object.keys(schema)) {
      touched[fieldName] = true;
    }
    return touched;
  }

  private async checkFields(
    schema: Record<string, unknown>,
    scope: Scope,
  ): Promise<ValidationError[]> {
    const errors: ValidationError[] = [];
    for (const [fieldName, fieldRules] of Object.entries(schema)) {
      const value = ownValueOf(scope.resource, fieldName);
      const fieldErrors = await this.checkValue(
        value,
        fieldName,
        fieldRules,
        scope,
      );
      errors.push(...fieldErrors);
    }
    return errors;
  }

  private async checkValue(
    value: unknown,
    fieldName: string,
    fieldRules: unknown,
    scope: Scope,
  ): Promise<ValidationError[]> {
    const ruleList: unknown[] = Array.isArray(fieldRules)
      ? fieldRules
      : [fieldRules];
    const rules = ruleList.map((rule) => this.parseRule(rule, fieldName));
    const errors: ValidationError[] = [];
    for (const rule of rules) {
      const args: ValidatorArgs = {
        value,
        params: rule.params,
        resource: scope.resource,
        rootResource: scope.rootResource,
        fieldName,
        itemIndex: scope.itemIndex,
        context: scope.context,
        message: rule.message,
        t: (key, params) => this.t(key, params),
      };
      const result = await rule.validator(args);
      const ruleErrors = this.errorsOf(result, rule, args);
      errors.push(...ruleErrors);
      const hasFailed = ruleErrors.length > 0;
      if (hasFailed && this.shouldStopAtFirstFailure) {
        return errors;
      }
    }
    return errors;
  }

  private parseRule(rule: unknown, fieldName: string): ParsedRule {
    if (isValidatorFunction(rule)) {
      return { validator: rule, params: [], message: undefined, key: undefined };
    }
    if (typeof rule === 'string') {
      const parts = rule.split(':');
      return {
        validator: this.validatorOf(parts[0], fieldName),
        params: parts.slice(1),
        message: undefined,
        key: undefined,
      };
    }
    if (Array.isArray(rule)) {
      return {
        validator: this.validatorOf(rule[0], fieldName),
        params: rule.slice(1),
        message: undefined,
        key: undefined,
      };
    }
    if (!isNonArrayObject(rule)) {
      throw new Error(`Unknown rule "${String(rule)}" in field "${fieldName}"`);
    }
    return {
      validator: this.validatorOf(rule.name, fieldName),
      params: paramsOf(rule.params),
      message: isRuleMessage(rule.message) ? rule.message : undefined,
      key: typeof rule.key === 'string' ? rule.key : undefined,
    };
  }

  private validatorOf(name: unknown, fieldName: string): Validator {
    const validator =
      typeof name === 'string' ? this.validators.get(name) : undefined;
    if (validator === undefined) {
      throw new Error(`Unknown rule "${String(name)}" in field "${fieldName}"`);
    }
    return validator;
  }

  private errorsOf(
    result: RuleResult,
    rule: ParsedRule,
    args: ValidatorArgs,
  ): ValidationError[] {
    if (result === undefined || result === null) {
      return [];
    }
    if (typeof result === 'string') {
      return [this.ruleErrorOf(args.fieldName, result, undefined, rule, args)];
    }
    if (Array.isArray(result)) {
      return result.map((error) => this.listedErrorOf(error, rule, args));
    }
    const isRuleError =
      isNonArrayObject(result) && typeof result.key === 'string';
    if (!isRuleError) {
      throw new Error(
        `Rule in field "${args.fieldName}" returned an unsupported result`,
      );
    }
    return [
      this.ruleErrorOf(args.fieldName, result.key, result.params, rule, args),
    ];
  }

  private listedErrorOf(
    error: FieldError,
    rule: ParsedRule,
    args: ValidatorArgs,
  ): ValidationError {
    if (typeof error.message === 'string') {
      return copyOfError(error, error.message);
    }
    return this.ruleErrorOf(error.field, error.key, error.params, rule, args);
  }

  private ruleErrorOf(
    field: string,
    resultKey: string,
    params: MessageParams | undefined,
    rule: ParsedRule,
    args: ValidatorArgs,
  ): ValidationError {
    const key = rule.key ?? resultKey;
    const message = this.messageOf(key, params, rule, args);
    if (params === undefined) {
      return { field, key, message };
    }
    return { field, key, params, message };
  }

  private messageOf(
    key: string,
    params: MessageParams | undefined,
    rule: ParsedRule,
    args: ValidatorArgs,
  ): string {
    if (typeof rule.message === 'string') {
      return rule.message;
    }
    if (typeof rule.message === 'function') {
      return rule.message(args);
    }
    return this.t(key, params);
  }

  private checkEach(args: ValidatorArgs): Promise<RuleResult> {
    const itemSchemaOrRules = args.params[0];
    if (Array.isArray(itemSchemaOrRules)) {
      return this.checkItems(itemSchemaOrRules, args);
    }
    if (!isNonArrayObject(itemSchemaOrRules)) {
      throw new Error(
        `Rule "each" in field "${args.fieldName}" expects a schema or a list of rules`,
      );
    }
    return this.checkItems([['object', itemSchemaOrRules]], args);
  }

  private checkObject(args: ValidatorArgs): Promise<RuleResult> {
    const schema = args.params[0];
    if (!isNonArrayObject(schema)) {
      throw new Error(
        `Rule "object" in field "${args.fieldName}" expects a schema`,
      );
    }
    return this.checkNestedObject(schema, args);
  }

  private async checkItems(
    itemRules: unknown[],
    args: ValidatorArgs,
  ): Promise<RuleResult> {
    if (isEmpty(args.value)) {
      return undefined;
    }
    if (!Array.isArray(args.value)) {
      return 'array';
    }
    const errors: ValidationError[] = [];
    for (const [index, item] of args.value.entries()) {
      const itemScope: Scope = {
        resource: args.resource,
        rootResource: args.rootResource,
        itemIndex: index,
        context: args.context,
      };
      const itemErrors = await this.checkValue(
        item,
        `${args.fieldName}[${index}]`,
        itemRules,
        itemScope,
      );
      errors.push(...itemErrors);
    }
    return errors;
  }

  private async checkNestedObject(
    schema: Record<string, unknown>,
    args: ValidatorArgs,
  ): Promise<RuleResult> {
    if (isEmpty(args.value)) {
      return undefined;
    }
    if (!isNonArrayObject(args.value)) {
      return 'object';
    }
    const nestedScope: Scope = {
      resource: args.value,
      rootResource: args.rootResource,
      itemIndex: args.itemIndex,
      context: args.context,
    };
    const nestedErrors = await this.checkFields(schema, nestedScope);
    return nestedErrors.map((error) =>
      errorWithPrefix(error, `${args.fieldName}.`),
    );
  }
}
