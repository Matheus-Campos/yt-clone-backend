import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { StorageService } from '../storage/storage.interface';
import { QueueService } from '../queue/queue.service';
import { UPLOAD_COMPLETED_EXCHANGE } from '../queue/constants';
import { Video } from './video.entity';
import { CreateVideoDto } from './dto/create-video.dto';
import { CompleteUploadDto } from './dto/complete-upload.dto';

const PART_SIZE = 5 * 1024 * 1024; // 5MB

export interface UploadResult {
  video: Video;
  uploadId: string;
  uploadUrls: string[];
}

@Injectable()
export class VideosService {
  constructor(
    @InjectRepository(Video)
    private readonly videosRepository: Repository<Video>,
    private readonly storageService: StorageService,
    private readonly queueService: QueueService,
  ) {}

  async create(dto: CreateVideoDto): Promise<UploadResult> {
    const video = this.videosRepository.create(dto);
    const saved = await this.videosRepository.save(video);
    const key = `${saved.id}/original`;

    const partCount = Math.max(1, Math.ceil(dto.size / PART_SIZE));

    const { uploadId } = await this.storageService.initiateMultipartUpload(
      key,
      dto.mimetype,
    );

    const urls: string[] = [];
    for (let i = 1; i <= partCount; i++) {
      const url = await this.storageService.generatePartUploadUrl(
        key,
        uploadId,
        i,
      );
      urls.push(url);
    }

    return { video: saved, uploadId, uploadUrls: urls };
  }

  findAll(): Promise<Video[]> {
    return this.videosRepository.find({ order: { createdAt: 'DESC' } });
  }

  async findOne(id: string): Promise<Video> {
    const video = await this.videosRepository.findOneBy({ id });
    if (!video) {
      throw new NotFoundException('Video not found');
    }
    return video;
  }

  async complete(id: string, dto: CompleteUploadDto): Promise<void> {
    const video = await this.videosRepository.findOneBy({ id });
    if (!video) {
      throw new NotFoundException('Video not found');
    }

    const key = `${id}/original`;
    await this.storageService.completeMultipartUpload(
      key,
      dto.uploadId,
      dto.parts,
    );

    video.status = 'uploaded';
    await this.videosRepository.save(video);

    for (const resolution of ['240p', '720p', '1080p'] as const) {
      this.queueService.publish(UPLOAD_COMPLETED_EXCHANGE, '', {
        videoId: id,
        key,
        mimetype: video.mimetype,
        size: video.size,
        resolution,
      });
    }
  }
}
