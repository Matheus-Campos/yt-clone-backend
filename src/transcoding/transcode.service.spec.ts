import { Test, TestingModule } from '@nestjs/testing';
import { QueueService } from '../queue/queue.service';
import { TranscodeService } from './transcode.service';

describe('TranscodeService', () => {
  let service: TranscodeService;
  let queueService: QueueService;
  let handler: (msg: object) => Promise<void>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TranscodeService,
        {
          provide: QueueService,
          useValue: {
            consume: jest
              .fn()
              .mockImplementation(
                (_queue: string, _exchange: string, h: (msg: object) => Promise<void>) => {
                  handler = h;
                },
              ),
          },
        },
      ],
    }).compile();

    service = module.get(TranscodeService);
    queueService = module.get(QueueService);
  });

  describe('onModuleInit', () => {
    it('registers a consumer on videos.transcode', async () => {
      await service.onModuleInit();

      expect(queueService.consume).toHaveBeenCalledWith(
        'videos.transcode',
        'videos.upload.completed',
        expect.any(Function),
      );
    });

    it('logs received messages without throwing', async () => {
      await service.onModuleInit();

      await expect(
        handler({
          videoId: 'uuid-1',
          key: 'uuid-1/original',
          mimetype: 'video/mp4',
          size: 1048576,
        }),
      ).resolves.toBeUndefined();
    });
  });
});
