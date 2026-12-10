import ElegantValidator from './elegant-validator.js';

export default ElegantValidator;
export {
  existingIdValidator,
  existingIdsValidator,
  uniqueValidator,
} from './database-validators.js';
export { defaultMessagesEn, defaultMessagesRu } from './messages.js';
export type {
  Options,
  RuleResult,
  RuleSpec,
  Schema,
  ValidationError,
  ValidationResult,
  Validator,
  ValidatorArgs,
} from './types.js';
