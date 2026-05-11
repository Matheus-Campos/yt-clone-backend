import { Injectable, OnModuleInit, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { spawn } from 'node:child_process';
import { mkdir, rm, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { QueueService } from '../queue/queue.service';
import { UPLOAD_COMPLETED_EXCHANGE, TRANSCODE_QUEUE } from '../queue/constants';
import { StorageService } from '../storage/storage.interface';
import { Video } from '../videos/video.entity';

interface TranscodeJob {
  videoId: string;
  key: string;
  mimetype: string;
  size: number;
  resolution: '240p' | '720p' | '1080p';
}

interface ResolutionConfig {
  width: number;
  height: number;
  bandwidth: number;
}

const RESOLUTIONS: Record<string, ResolutionConfig> = {
  '240p': { width: 426, height: 240, bandwidth: 400000 },
  '720p': { width: 1280, height: 720, bandwidth: 2800000 },
  '1080p': { width: 1920, height: 1080, bandwidth: 5000000 },
};

function buildMasterPlaylist(): string {
  const variants = Object.entries(RESOLUTIONS).map(
    ([name, cfg]) =>
      `#EXT-X-STREAM-INF:BANDWIDTH=${cfg.bandwidth},RESOLUTION=${cfg.width}x${cfg.height}\n${name}/playlist.m3u8`,
  );
  return `#EXTM3U\n${variants.join('\n')}\n`;
}

@Injectable()
export class TranscodeService implements OnModuleInit {
  private readonly logger = new Logger(TranscodeService.name);

  constructor(
    private readonly queueService: QueueService,
    private readonly storageService: StorageService,
    @InjectRepository(Video)
    private readonly videosRepository: Repository<Video>,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.queueService.consume(
      TRANSCODE_QUEUE,
      UPLOAD_COMPLETED_EXCHANGE,
      (msg) => this.handle(msg as TranscodeJob),
    );

    this.logger.log('Listening on videos.transcode');
  }

  private async handle(job: TranscodeJob): Promise<void> {
    const res = RESOLUTIONS[job.resolution];
    const playlistKey = `${job.key}/${job.resolution}/playlist.m3u8`;

    if (await this.storageService.objectExists(playlistKey)) {
      this.logger.log(
        `Skipping videoId=${job.videoId} resolution=${job.resolution} (already done)`,
      );
      await this.maybeFinalize(job.videoId, job.key);
      return;
    }

    const workDir = join(
      tmpdir(),
      `transcode-${job.videoId}-${job.resolution}`,
    );
    const inputPath = join(workDir, 'original');

    this.logger.log(
      `Transcoding videoId=${job.videoId} resolution=${job.resolution}`,
    );

    try {
      await mkdir(workDir, { recursive: true });
      await this.storageService.downloadToFile(job.key, inputPath);

      await this.transcode(inputPath, workDir, job.resolution, res);
      await this.uploadOutputs(workDir, job.key, job.resolution);

      await this.maybeFinalize(job.videoId, job.key);
    } finally {
      await rm(workDir, { recursive: true, force: true });
    }
  }

  private async transcode(
    inputPath: string,
    workDir: string,
    name: string,
    res: ResolutionConfig,
  ): Promise<void> {
    const outDir = join(workDir, name);
    await mkdir(outDir, { recursive: true });

    const scaleFilter = `scale=w=${res.width}:h=${res.height}:force_original_aspect_ratio=decrease,pad=${res.width}:${res.height}:(ow-iw)/2:(oh-ih)/2`;

    await new Promise<void>((resolve, reject) => {
      const proc = spawn('ffmpeg', [
        '-i',
        inputPath,
        '-vf',
        scaleFilter,
        '-force_key_frames',
        'expr:gte(t,n_forced*6)',
        '-sc_threshold',
        '0',
        '-g',
        '180',
        '-c:v',
        'libx264',
        '-preset',
        'fast',
        '-crf',
        '23',
        '-c:a',
        'aac',
        '-b:a',
        '128k',
        '-hls_time',
        '6',
        '-hls_list_size',
        '0',
        '-hls_segment_filename',
        join(outDir, '%03d.ts'),
        join(outDir, 'playlist.m3u8'),
      ]);

      let stderr = '';

      proc.stderr?.on('data', (chunk: Buffer) => {
        stderr += chunk.toString();
      });

      proc.on('close', (code) => {
        if (code === 0) {
          resolve();
        } else {
          reject(new Error(`ffmpeg exited ${code}: ${stderr.slice(-200)}`));
        }
      });

      proc.on('error', reject);
    });
  }

  private async uploadOutputs(
    workDir: string,
    baseKey: string,
    resolution: string,
  ): Promise<void> {
    const outDir = join(workDir, resolution);
    const files = await readdir(outDir);

    await Promise.all(
      files.map((file) =>
        this.storageService.uploadLocalFile(
          `${baseKey}/${resolution}/${file}`,
          join(outDir, file),
          file.endsWith('.m3u8')
            ? 'application/vnd.apple.mpegurl'
            : 'video/mp2t',
        ),
      ),
    );
  }

  private async maybeFinalize(videoId: string, baseKey: string): Promise<void> {
    const allDone = (
      await Promise.all([
        this.storageService.objectExists(`${baseKey}/240p/playlist.m3u8`),
        this.storageService.objectExists(`${baseKey}/720p/playlist.m3u8`),
        this.storageService.objectExists(`${baseKey}/1080p/playlist.m3u8`),
      ])
    ).every(Boolean);

    if (allDone) {
      const masterContent = buildMasterPlaylist();
      await this.storageService.uploadBuffer(
        `${baseKey}/master.m3u8`,
        Buffer.from(masterContent, 'utf8'),
        'application/vnd.apple.mpegurl',
      );

      await this.videosRepository.update(
        { id: videoId, status: 'uploaded' },
        { status: 'processed', manifestUrl: `${baseKey}/master.m3u8` },
      );
      this.logger.log(`All resolutions done videoId=${videoId}`);
    }
  }
}
