import { Test, TestingModule } from '@nestjs/testing';
import { VideosController } from './videos.controller';
import { VideosService } from './videos.service';
import { CreateVideoDto } from './dto/create-video.dto';
import { CompleteUploadDto } from './dto/complete-upload.dto';
import { Video } from './video.entity';
import { UploadResult } from './videos.service';

describe('VideosController', () => {
  let controller: VideosController;
  let service: VideosService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [VideosController],
      providers: [
        {
          provide: VideosService,
          useValue: {
            create: jest.fn(),
            complete: jest.fn(),
            findAll: jest.fn(),
            findOne: jest.fn(),
          },
        },
      ],
    }).compile();

    controller = module.get<VideosController>(VideosController);
    service = module.get<VideosService>(VideosService);
  });

  const makeDto = (): CreateVideoDto => ({
    name: 'test.mp4',
    description: 'desc',
    mimetype: 'video/mp4',
    size: 4096,
  });

  describe('findAll', () => {
    it('delegates to VideosService.findAll', async () => {
      const videos = [
        { id: 'uuid-1', name: 'a.mp4' },
        { id: 'uuid-2', name: 'b.mp4' },
      ];
      jest.spyOn(service, 'findAll').mockResolvedValue(videos as any);

      expect(await controller.findAll()).toEqual(videos);
      expect(service.findAll).toHaveBeenCalled();
    });
  });

  describe('findOne', () => {
    it('delegates to VideosService.findOne', async () => {
      const video = { id: 'uuid-1', name: 'a.mp4' };
      jest.spyOn(service, 'findOne').mockResolvedValue(video as any);

      expect(await controller.findOne('uuid-1')).toEqual(video);
      expect(service.findOne).toHaveBeenCalledWith('uuid-1');
    });
  });

  describe('upload', () => {
    it('delegates to VideosService.create', async () => {
      const dto = makeDto();
      const video = { id: 'uuid-1', ...dto, createdAt: new Date() } as Video;
      const result: UploadResult = {
        video,
        uploadId: 'upload-1',
        uploadUrls: ['http://minio/url?sign=abc'],
      };
      jest.spyOn(service, 'create').mockResolvedValue(result);

      expect(await controller.upload(dto)).toEqual(result);
      expect(service.create).toHaveBeenCalledWith(dto);
    });
  });

  describe('complete', () => {
    it('delegates to VideosService.complete', async () => {
      const dto: CompleteUploadDto = {
        uploadId: 'upload-1',
        parts: [{ partNumber: 1, etag: 'etag-1' }],
      };
      jest.spyOn(service, 'complete').mockResolvedValue();

      await controller.complete('uuid-1', dto);

      expect(service.complete).toHaveBeenCalledWith('uuid-1', dto);
    });
  });
});
