import { Module, Global } from '@nestjs/common';
import { S3Client } from '@aws-sdk/client-s3';
import { StorageService } from './storage.interface';
import { S3StorageService } from './s3-storage.service';

@Global()
@Module({
  providers: [
    {
      provide: S3Client,
      useFactory: () =>
        new S3Client({
          endpoint: process.env.S3_ENDPOINT || 'http://localhost:9000',
          region: process.env.S3_REGION || 'us-east-1',
          credentials: {
            accessKeyId: process.env.S3_ACCESS_KEY || 'minioadmin',
            secretAccessKey: process.env.S3_SECRET_KEY || 'minioadmin',
          },
          forcePathStyle: true,
        }),
    },
    {
      provide: StorageService,
      useClass: S3StorageService,
    },
  ],
  exports: [StorageService],
})
export class StorageModule {}
