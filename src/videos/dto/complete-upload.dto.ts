import { Type } from 'class-transformer';
import {
  IsString,
  IsNumber,
  IsArray,
  ValidateNested,
} from 'class-validator';

export class UploadedPartDto {
  @IsNumber()
  partNumber: number;

  @IsString()
  etag: string;
}

export class CompleteUploadDto {
  @IsString()
  uploadId: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => UploadedPartDto)
  parts: UploadedPartDto[];
}
