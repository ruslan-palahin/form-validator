import ElegantValidator, {
  existingIdValidator,
  type Schema,
} from '../src/index.js';

const ev = new ElegantValidator({
  carrierExists: existingIdValidator(async () => true),
});

const plainValidator = new ElegantValidator();

void ev.isValid({}, {
  email: ['required', 'email', ['length', 7, 255]],
  name: 'required',
  code: 'length:3:255',
  carrierId: ['required', 'carrierExists', ['carrierExists', 'extra']],
  role: [['oneOf', 'admin', 'dispatcher']],
  items: [['each', { sku: ['required', ['matches', '^[A-Z]+$']] }]],
  tags: [['each', ['required', ['length', 2]]]],
  address: [['object', { city: 'required' }]],
  title: [{ name: 'length', params: [3], key: 'title.short' }],
  note: [({ value }) => (value === 'x' ? 'invalid' : undefined)],
});

const storedSchema: Schema = {
  email: ['required', 'email'],
  quantity: [['integer', 1, 100]],
};

void plainValidator.isValid({}, storedSchema);

const constSchema = {
  email: ['required', 'email', ['length', 7, 255]],
  items: [['each', { sku: 'required' }]],
} as const;

void plainValidator.isValid({}, constSchema);

// @ts-expect-error
void ev.isValid({}, { email: ['requird'] });

// @ts-expect-error
void ev.isValid({}, { email: [['lenght', 7, 255]] });

// @ts-expect-error
void ev.isValid({}, { email: 'lenght:7:255' });

// @ts-expect-error
void ev.isValid({}, { carrierId: ['carrierExist'] });

// @ts-expect-error
void plainValidator.isValid({}, { carrierId: ['carrierExists'] });

// @ts-expect-error
void ev.isValid({}, { email: ['length', 7, 255] });

// @ts-expect-error
void ev.isValid({}, { items: ['each', { sku: 'required' }] });

// @ts-expect-error
void ev.isValid({}, { items: [['each', { sku: ['requird'] }]] });
