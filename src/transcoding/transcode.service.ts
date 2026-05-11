import { Injectable, OnModuleInit, Logger } from '@nestjs/common';
import { QueueService } from '../queue/queue.service';

interface UploadCompleted {
  videoId: string;
  key: string;
  mimetype: string;
  size: number;
}

@Injectable()
export class TranscodeService implements OnModuleInit {
  private readonly logger = new Logger(TranscodeService.name);

  constructor(private readonly queueService: QueueService) {}

  async onModuleInit(): Promise<void> {
    await this.queueService.consume(
      'videos.transcode',
      'videos.upload.completed',
      (msg) => this.handle(msg as UploadCompleted),
    );

    this.logger.log('Listening on videos.transcode');
  }

  private async handle(msg: UploadCompleted): Promise<void> {
    this.logger.log(
      `Received job: videoId=${msg.videoId} key=${msg.key} mimetype=${msg.mimetype}`,
    );
  }
}
