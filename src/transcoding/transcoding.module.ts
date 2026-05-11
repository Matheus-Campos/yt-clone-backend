import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Video } from '../videos/video.entity';
import { TranscodeService } from './transcode.service';

@Module({
  imports: [TypeOrmModule.forFeature([Video])],
  providers: [TranscodeService],
})
export class TranscodingModule {}
