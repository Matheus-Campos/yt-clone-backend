import { validate } from 'class-validator';
import { CreateVideoDto } from './create-video.dto';

describe('CreateVideoDto', () => {
  const valid = (): CreateVideoDto =>
    Object.assign(new CreateVideoDto(), {
      name: 'test.mp4',
      mimetype: 'video/mp4',
      size: 1024,
    });

  it('passes with valid input', async () => {
    expect(await validate(valid())).toHaveLength(0);
  });

  it('passes without description', async () => {
    const dto = valid();
    expect(dto.description).toBeUndefined();
    expect(await validate(dto)).toHaveLength(0);
  });

  it('fails when name is missing', async () => {
    const dto = valid();
    delete (dto as Record<string, unknown>).name;
    const errors = await validate(dto);
    expect(errors).toHaveLength(1);
    expect(errors[0].property).toBe('name');
  });

  it('fails when mimetype is missing', async () => {
    const dto = valid();
    delete (dto as Record<string, unknown>).mimetype;
    const errors = await validate(dto);
    expect(errors).toHaveLength(1);
    expect(errors[0].property).toBe('mimetype');
  });

  it('fails when size is missing', async () => {
    const dto = valid();
    delete (dto as Record<string, unknown>).size;
    const errors = await validate(dto);
    expect(errors).toHaveLength(1);
    expect(errors[0].property).toBe('size');
  });

  it('fails when size is not a number', async () => {
    const dto = valid();
    dto.size = 'not-a-number' as any;
    const errors = await validate(dto);
    expect(errors).toHaveLength(1);
    expect(errors[0].property).toBe('size');
  });

  it('fails when size is 0', async () => {
    const dto = valid();
    dto.size = 0;
    const errors = await validate(dto);
    expect(errors).toHaveLength(1);
    expect(errors[0].property).toBe('size');
  });

  it('fails when size exceeds 250MB', async () => {
    const dto = valid();
    dto.size = 262144001; // 250MB + 1
    const errors = await validate(dto);
    expect(errors).toHaveLength(1);
    expect(errors[0].property).toBe('size');
  });

  it('fails when multiple fields are invalid', async () => {
    const dto = new CreateVideoDto();
    const errors = await validate(dto);
    expect(errors).toHaveLength(3);
    const properties = errors.map((e) => e.property);
    expect(properties).toContain('name');
    expect(properties).toContain('mimetype');
    expect(properties).toContain('size');
  });
});
