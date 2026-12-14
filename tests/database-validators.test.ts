import { describe, expect, it, vi } from 'vitest';
import ElegantValidator, {
  existingIdValidator,
  existingIdsValidator,
  uniqueValidator,
} from '../src/index.js';

const keysOf = (errors: { field: string; key: string; params?: Record<string, string | number> }[]) =>
  errors.map((error) => ({ field: error.field, key: error.key, params: error.params }));

describe('uniqueValidator', () => {
  const findOwnerId = vi.fn(async (businessId: string) => {
    if (businessId === 'FREE') {
      return null;
    }
    return 7;
  });
  const ev = new ElegantValidator({ businessIdFree: uniqueValidator(findOwnerId) });

  it('passes a free value', async () => {
    const result = await ev.isValid({ businessId: 'FREE' }, { businessId: ['required', 'businessIdFree'] });

    expect(result.isValid).toBe(true);
    expect(findOwnerId).toHaveBeenLastCalledWith('FREE');
  });

  it('rejects a value another record owns when creating', async () => {
    const result = await ev.isValid({ businessId: 'TAKEN' }, { businessId: 'businessIdFree' });

    expect(result.errorsArray).toEqual([{ field: 'businessId', key: 'taken', message: 'Already taken' }]);
  });

  it('passes the value of the record being edited', async () => {
    const result = await ev.isValid({ businessId: 'TAKEN' }, { businessId: 'businessIdFree' }, { ownId: 7 });

    expect(result.isValid).toBe(true);
  });

  it('compares the owner id strictly', async () => {
    const result = await ev.isValid({ businessId: 'TAKEN' }, { businessId: 'businessIdFree' }, { ownId: '7' });

    expect(keysOf(result.errorsArray)).toEqual([{ field: 'businessId', key: 'taken' }]);
  });

  it('skips the lookup for an empty or non-text value', async () => {
    findOwnerId.mockClear();

    const empty = await ev.isValid({ businessId: '' }, { businessId: 'businessIdFree' });
    const number = await ev.isValid({ businessId: 5 }, { businessId: 'businessIdFree' });

    expect(empty.isValid).toBe(true);
    expect(keysOf(number.errorsArray)).toEqual([{ field: 'businessId', key: 'text' }]);
    expect(findOwnerId).not.toHaveBeenCalled();
  });
});

describe('existingIdValidator', () => {
  const findCarrier = vi.fn(async (id: number) => id === 1);
  const ev = new ElegantValidator({ carrierExists: existingIdValidator(findCarrier) });

  it('passes an id the lookup finds', async () => {
    const result = await ev.isValid({ carrierId: 1 }, { carrierId: ['required', 'carrierExists'] });

    expect(result.isValid).toBe(true);
    expect(findCarrier).toHaveBeenLastCalledWith(1);
  });

  it('rejects an id the lookup does not find', async () => {
    const result = await ev.isValid({ carrierId: 2 }, { carrierId: 'carrierExists' });

    expect(result.errorsArray).toEqual([{ field: 'carrierId', key: 'notFound', message: 'Not found' }]);
  });

  it('rejects a missing record returned as null', async () => {
    const nullValidator = new ElegantValidator({ carrierExists: existingIdValidator(async () => null) });

    const result = await nullValidator.isValid({ carrierId: 3 }, { carrierId: 'carrierExists' });

    expect(keysOf(result.errorsArray)).toEqual([{ field: 'carrierId', key: 'notFound' }]);
  });

  it('rejects an invalid id without calling the lookup', async () => {
    findCarrier.mockClear();

    const zero = await ev.isValid({ carrierId: 0 }, { carrierId: 'carrierExists' });
    const text = await ev.isValid({ carrierId: '1' }, { carrierId: 'carrierExists' });

    expect(keysOf(zero.errorsArray)).toEqual([{ field: 'carrierId', key: 'min', params: { n: 1 } }]);
    expect(keysOf(text.errorsArray)).toEqual([{ field: 'carrierId', key: 'integer' }]);
    expect(findCarrier).not.toHaveBeenCalled();
  });

  it('passes an empty value without calling the lookup', async () => {
    findCarrier.mockClear();

    const result = await ev.isValid({ carrierId: null }, { carrierId: 'carrierExists' });

    expect(result.isValid).toBe(true);
    expect(findCarrier).not.toHaveBeenCalled();
  });

  it('takes a key override from the object form', async () => {
    const result = await ev.isValid(
      { carrierId: 2 },
      { carrierId: [{ name: 'carrierExists', key: 'carrier.notFound' }] },
    );

    expect(result.errorsArray).toEqual([
      { field: 'carrierId', key: 'carrier.notFound', message: 'carrier.notFound' },
    ]);
  });
});

describe('existingIdsValidator', () => {
  it('looks up unique ids once and marks every missing position', async () => {
    const listExistingIds = vi.fn(async () => [1]);
    const ev = new ElegantValidator({ sitesExist: existingIdsValidator(listExistingIds) });

    const result = await ev.isValid({ siteIds: [3, 1, 3, 2] }, { siteIds: ['required', 'sitesExist'] });

    expect(listExistingIds).toHaveBeenCalledTimes(1);
    expect(listExistingIds).toHaveBeenCalledWith([3, 1, 2]);
    expect(keysOf(result.errorsArray)).toEqual([
      { field: 'siteIds[0]', key: 'notFound' },
      { field: 'siteIds[2]', key: 'notFound' },
      { field: 'siteIds[3]', key: 'notFound' },
    ]);
  });

  it('rejects invalid ids without calling the lookup', async () => {
    const listExistingIds = vi.fn(async () => [1]);
    const ev = new ElegantValidator({ sitesExist: existingIdsValidator(listExistingIds) });

    const result = await ev.isValid({ siteIds: [1, 0, 'x', 1.5] }, { siteIds: 'sitesExist' });

    expect(keysOf(result.errorsArray)).toEqual([
      { field: 'siteIds[1]', key: 'min', params: { n: 1 } },
      { field: 'siteIds[2]', key: 'integer' },
      { field: 'siteIds[3]', key: 'integer' },
    ]);
    expect(listExistingIds).not.toHaveBeenCalled();
  });

  it('rejects a value that is not a list and passes an empty list without a lookup', async () => {
    const listExistingIds = vi.fn(async () => []);
    const ev = new ElegantValidator({ sitesExist: existingIdsValidator(listExistingIds) });

    const text = await ev.isValid({ siteIds: '1' }, { siteIds: 'sitesExist' });
    const emptyList = await ev.isValid({ siteIds: [] }, { siteIds: 'sitesExist' });
    const emptyValue = await ev.isValid({ siteIds: null }, { siteIds: 'sitesExist' });

    expect(keysOf(text.errorsArray)).toEqual([{ field: 'siteIds', key: 'array' }]);
    expect(emptyList.isValid).toBe(true);
    expect(emptyValue.isValid).toBe(true);
    expect(listExistingIds).not.toHaveBeenCalled();
  });

  it('takes a key override from the object form for every listed error', async () => {
    const ev = new ElegantValidator({ sitesExist: existingIdsValidator(async () => [1]) });

    const result = await ev.isValid(
      { siteIds: [11, 1, 12] },
      { siteIds: [{ name: 'sitesExist', key: 'site.notFound' }] },
    );

    expect(result.errorsArray).toEqual([
      { field: 'siteIds[0]', key: 'site.notFound', message: 'site.notFound' },
      { field: 'siteIds[2]', key: 'site.notFound', message: 'site.notFound' },
    ]);
  });
});
