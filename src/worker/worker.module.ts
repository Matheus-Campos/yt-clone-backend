import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { StorageModule } from '../storage/storage.module';
import { QueueModule } from '../queue/queue.module';
import { TranscodingModule } from '../transcoding/transcoding.module';

@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: 'postgres',
      host: process.env.DB_HOST || 'localhost',
      port: parseInt(process.env.DB_PORT || '5432', 10),
      username: process.env.DB_USER || 'app',
      password: process.env.DB_PASSWORD || 'app-password',
      database: process.env.DB_NAME || 'ytclone',
      autoLoadEntities: true,
    }),
    StorageModule,
    QueueModule,
    TranscodingModule,
  ],
})
export class WorkerModule {}
