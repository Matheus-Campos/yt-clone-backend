import { validate } from 'class-validator';
import { CreateVideoDto } from './create-video.dto';

describe('CreateVideoDto', () => {
  it('passes with valid input', async () => {
    const dto = new CreateVideoDto();
    dto.name = 'test.mp4';
    dto.mimetype = 'video/mp4';
    dto.size = 1024;

    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });

  it('passes without description', async () => {
    const dto = new CreateVideoDto();
    dto.name = 'test.mp4';
    dto.mimetype = 'video/mp4';
    dto.size = 1024;

    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
    expect(dto.description).toBeUndefined();
  });

  it('fails when name is missing', async () => {
    const dto = new CreateVideoDto();
    dto.mimetype = 'video/mp4';
    dto.size = 1024;

    const errors = await validate(dto);
    expect(errors).toHaveLength(1);
    expect(errors[0].property).toBe('name');
  });

  it('fails when mimetype is missing', async () => {
    const dto = new CreateVideoDto();
    dto.name = 'test.mp4';
    dto.size = 1024;

    const errors = await validate(dto);
    expect(errors).toHaveLength(1);
    expect(errors[0].property).toBe('mimetype');
  });

  it('fails when size is missing', async () => {
    const dto = new CreateVideoDto();
    dto.name = 'test.mp4';
    dto.mimetype = 'video/mp4';

    const errors = await validate(dto);
    expect(errors).toHaveLength(1);
    expect(errors[0].property).toBe('size');
  });

  it('fails when size is not a number', async () => {
    const dto = new CreateVideoDto();
    dto.name = 'test.mp4';
    dto.mimetype = 'video/mp4';
    dto.size = 'not-a-number' as any;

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
