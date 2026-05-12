import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { spawn } from 'node:child_process';
import { mkdir, readdir, rm } from 'node:fs/promises';
import { EventEmitter } from 'node:stream';
import { QueueService } from '../queue/queue.service';
import { StorageService } from '../storage/storage.interface';
import { Video } from '../videos/video.entity';
import { TranscodeService } from './transcode.service';

jest.mock('node:child_process', () => ({
  spawn: jest.fn(),
}));

jest.mock('node:fs/promises', () => ({
  mkdir: jest.fn(),
  rm: jest.fn(),
  readdir: jest.fn(),
}));

function mockFfmpeg(): EventEmitter {
  const proc = new EventEmitter();
  proc['stderr'] = new EventEmitter();
  (spawn as jest.Mock).mockReturnValue(proc);

  const origOn = proc.on.bind(proc);
  jest
    .spyOn(proc, 'on')
    .mockImplementation((event: string, cb: (...args: any[]) => void) => {
      if (event === 'close') {
        setImmediate(() => cb(0));
      }
      return origOn(event, cb);
    });

  return proc;
}

describe('TranscodeService', () => {
  let service: TranscodeService;
  let queueService: QueueService;
  let storageService: StorageService;
  let videosRepository: { update: jest.Mock };
  let consumerHandler: (msg: object) => Promise<void>;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TranscodeService,
        {
          provide: QueueService,
          useValue: {
            consume: jest
              .fn()
              .mockImplementation(
                (_queue: string, h: (msg: object) => Promise<void>) => {
                  consumerHandler = h;
                },
              ),
          },
        },
        {
          provide: StorageService,
          useValue: {
            downloadToFile: jest.fn().mockResolvedValue(undefined),
            uploadLocalFile: jest.fn().mockResolvedValue(undefined),
            uploadBuffer: jest.fn().mockResolvedValue(undefined),
            objectExists: jest.fn().mockResolvedValue(false),
            getObjectUrl: jest
              .fn()
              .mockImplementation(
                (key: string) =>
                  `http://minio:9000/videos/${key}`,
              ),
          },
        },
        {
          provide: getRepositoryToken(Video),
          useValue: { update: jest.fn().mockResolvedValue(undefined) },
        },
      ],
    }).compile();

    service = module.get(TranscodeService);
    queueService = module.get(QueueService);
    storageService = module.get(StorageService);
    videosRepository = module.get(getRepositoryToken(Video));

    (mkdir as jest.Mock).mockResolvedValue(undefined);
    (rm as jest.Mock).mockResolvedValue(undefined);
    (readdir as jest.Mock).mockResolvedValue([
      'playlist.m3u8',
      '000.ts',
      '001.ts',
    ]);
  });

  const job = {
    videoId: 'uuid-1',
    key: 'uuid-1/original',
    mimetype: 'video/mp4',
    size: 1048576,
    resolution: '720p' as const,
  };

  describe('onModuleInit', () => {
    it('registers a consumer', async () => {
      await service.onModuleInit();
      expect(queueService.consume).toHaveBeenCalledWith(
        'videos.transcode.v2',
        expect.any(Function),
      );
    });
  });

  describe('transcode path', () => {
    it('downloads, transcodes, and uploads one resolution', async () => {
      await service.onModuleInit();
      mockFfmpeg();

      await consumerHandler(job);

      expect(storageService.downloadToFile).toHaveBeenCalledWith(
        'uuid-1/original',
        expect.stringContaining('transcode-uuid-1-720p'),
      );
      expect(spawn).toHaveBeenCalledTimes(1);
      expect(storageService.uploadLocalFile).toHaveBeenCalledTimes(3);
    });

    it('sets status to processed only when all 3 playlists exist', async () => {
      await service.onModuleInit();
      mockFfmpeg();

      // First call = skip check (returns false → proceed with transcode).
      // Remaining calls = finalize check (all return true → all done).
      (storageService.objectExists as jest.Mock)
        .mockResolvedValueOnce(false)
        .mockResolvedValue(true);

      await consumerHandler(job);

      expect(storageService.uploadBuffer).toHaveBeenCalledWith(
        'uuid-1/hls/master.m3u8',
        expect.any(Buffer),
        'application/vnd.apple.mpegurl',
      );
      expect(videosRepository.update).toHaveBeenCalledWith(
        { id: 'uuid-1', status: 'uploaded' },
        {
          status: 'processed',
          manifestUrl: 'http://minio:9000/videos/uuid-1/hls/master.m3u8',
        },
      );
    });

    it('does not set processed when not all resolutions are done', async () => {
      await service.onModuleInit();
      mockFfmpeg();

      await consumerHandler(job);

      expect(videosRepository.update).not.toHaveBeenCalled();
    });

    it('rejects when ffmpeg fails', async () => {
      await service.onModuleInit();

      const proc = new EventEmitter();
      proc['stderr'] = new EventEmitter();
      (spawn as jest.Mock).mockReturnValue(proc);

      const origOn = proc.on.bind(proc);
      jest
        .spyOn(proc, 'on')
        .mockImplementation((event: string, cb: (...args: any[]) => void) => {
          if (event === 'close') {
            setImmediate(() => cb(1));
          }
          return origOn(event, cb);
        });

      const promise = consumerHandler(job);
      await expect(promise).rejects.toThrow('ffmpeg exited 1');
    });
  });

  describe('skip path', () => {
    it('skips transcode and only runs finalize when output already exists', async () => {
      await service.onModuleInit();
      (storageService.objectExists as jest.Mock).mockResolvedValue(true);

      await consumerHandler(job);

      expect(spawn).not.toHaveBeenCalled();
      expect(storageService.downloadToFile).not.toHaveBeenCalled();
      expect(storageService.uploadBuffer).toHaveBeenCalledWith(
        'uuid-1/hls/master.m3u8',
        expect.any(Buffer),
        'application/vnd.apple.mpegurl',
      );
      expect(videosRepository.update).toHaveBeenCalledWith(
        { id: 'uuid-1', status: 'uploaded' },
        {
          status: 'processed',
          manifestUrl: 'http://minio:9000/videos/uuid-1/hls/master.m3u8',
        },
      );
    });
  });
});
