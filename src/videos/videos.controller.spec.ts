import { Test, TestingModule } from '@nestjs/testing';
import { VideosController } from './videos.controller';
import { VideosService } from './videos.service';
import { CreateVideoDto } from './dto/create-video.dto';
import { Video } from './video.entity';

describe('VideosController', () => {
  let controller: VideosController;
  let service: VideosService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [VideosController],
      providers: [
        {
          provide: VideosService,
          useValue: { create: jest.fn() },
        },
      ],
    }).compile();

    controller = module.get<VideosController>(VideosController);
    service = module.get<VideosService>(VideosService);
  });

  describe('upload', () => {
    it('delegates to VideosService.create', async () => {
      const dto: CreateVideoDto = {
        name: 'test.mp4',
        description: 'desc',
        mimetype: 'video/mp4',
        size: 4096,
      };

      const video = { id: 'uuid-1', ...dto, createdAt: new Date() } as Video;
      jest.spyOn(service, 'create').mockResolvedValue(video);

      const result = await controller.upload(dto);

      expect(service.create).toHaveBeenCalledWith(dto);
      expect(result).toEqual(video);
    });
  });
});
