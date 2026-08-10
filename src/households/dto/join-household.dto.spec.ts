import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';

import { JoinHouseholdDto } from './join-household.dto';

const validate = (payload: Record<string, unknown>) => {
  const dto = plainToInstance(JoinHouseholdDto, payload);
  return { dto, errors: validateSync(dto) };
};

describe('JoinHouseholdDto', () => {
  it('accepts the camelCase field', () => {
    const { dto, errors } = validate({ inviteCode: 'K7M2QPXR' });

    expect(errors).toHaveLength(0);
    expect(dto.inviteCode).toBe('K7M2QPXR');
  });

  it('accepts the snake_case invite_code from the API contract', () => {
    const { dto, errors } = validate({ invite_code: 'K7M2QPXR' });

    expect(errors).toHaveLength(0);
    expect(dto.inviteCode).toBe('K7M2QPXR');
  });

  it.each([
    ['lowercase', 'k7m2qpxr'],
    ['dashed', 'K7M2-QPXR'],
    ['spaced', ' K7M2 QPXR '],
    ['underscored', 'k7m2_qpxr'],
  ])('normalizes a %s code', (_label, input) => {
    const { dto, errors } = validate({ inviteCode: input });

    expect(errors).toHaveLength(0);
    expect(dto.inviteCode).toBe('K7M2QPXR');
  });

  it.each([
    ['too short', 'K7M2QP'],
    ['too long', 'K7M2QPXRA'],
    ['ambiguous characters', 'K7M2QPX0'],
    ['empty', ''],
  ])('rejects a %s code', (_label, input) => {
    const { errors } = validate({ inviteCode: input });

    expect(errors.length).toBeGreaterThan(0);
  });

  it('rejects a non-string code instead of coercing it', () => {
    const { errors } = validate({ inviteCode: 12345678 });

    expect(errors.length).toBeGreaterThan(0);
  });

  it('does not silently drop unknown characters into a different valid code', () => {
    // Stripping "O" would turn this into a 7-char string, never another real code.
    const { dto, errors } = validate({ inviteCode: 'K7M2QPXO' });

    expect(errors.length).toBeGreaterThan(0);
    expect(dto.inviteCode).toBe('K7M2QPXO');
  });
});
