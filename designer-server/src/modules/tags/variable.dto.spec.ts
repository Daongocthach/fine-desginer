import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateVariableDto, UpdateVariableDto } from './dto/variable.dto';

describe('variable DTOs scope', () => {
  it('accepts PROJECT and SESSION, case-insensitively', async () => {
    const dto = plainToInstance(CreateVariableDto, {
      name: 'view_mode',
      dataType: 'NUMBER',
      scope: 'session',
    });
    expect(dto.scope).toBe('SESSION');
    await expect(validate(dto)).resolves.toHaveLength(0);
  });

  it('leaves scope unset when the client does not send it (service uses PROJECT)', async () => {
    const dto = plainToInstance(CreateVariableDto, {
      name: 'weather',
      dataType: 'JSON',
    });
    expect(dto.scope).toBeUndefined();
    await expect(validate(dto)).resolves.toHaveLength(0);
  });

  it('rejects an unknown scope', async () => {
    const dto = plainToInstance(CreateVariableDto, {
      name: 'weather',
      dataType: 'JSON',
      scope: 'GLOBAL',
    });
    const errors = await validate(dto);
    expect(errors.map((error) => error.property)).toContain('scope');
  });

  it('allows changing the scope alone on update', async () => {
    const dto = plainToInstance(UpdateVariableDto, { scope: 'SESSION' });
    await expect(validate(dto)).resolves.toHaveLength(0);
    const bad = plainToInstance(UpdateVariableDto, { scope: 'x' });
    expect((await validate(bad)).map((error) => error.property)).toContain(
      'scope',
    );
  });
});
