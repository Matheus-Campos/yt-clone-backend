import { IsString, IsNumber, IsOptional } from 'class-validator';

export class CreateVideoDto {
  @IsString()
  name: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  mimetype: string;

  @IsNumber()
  size: number;
}
