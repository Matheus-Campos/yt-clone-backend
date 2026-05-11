import { IsString, IsNumber, IsOptional, Min, Max } from 'class-validator';

export class CreateVideoDto {
  @IsString()
  name: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  mimetype: string;

  @IsNumber()
  @Min(1)
  @Max(262144000) // 250MB
  size: number;
}
