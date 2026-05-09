import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Video } from './video.entity';
import { VideosService } from './videos.service';
import { CreateVideoDto } from './dto/create-video.dto';

describe('VideosService', () => {
  let service: VideosService;
  let repository: Repository<Video>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        VideosService,
        {
          provide: getRepositoryToken(Video),
          useValue: {
            create: jest.fn(),
            save: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<VideosService>(VideosService);
    repository = module.get<Repository<Video>>(getRepositoryToken(Video));
  });

  describe('create', () => {
    it('calls repository.create and repository.save', async () => {
      const dto: CreateVideoDto = {
        name: 'test.mp4',
        description: 'a test video',
        mimetype: 'video/mp4',
        size: 2048,
      };

      const entity = { id: 'uuid-1', ...dto, createdAt: new Date() } as Video;
      jest.spyOn(repository, 'create').mockReturnValue(entity);
      jest.spyOn(repository, 'save').mockResolvedValue(entity);

      const result = await service.create(dto);

      expect(repository.create).toHaveBeenCalledWith(dto);
      expect(repository.save).toHaveBeenCalledWith(entity);
      expect(result).toEqual(entity);
    });

    it('handles minimal dto without description', async () => {
      const dto: CreateVideoDto = {
        name: 'test.mp4',
        mimetype: 'video/mp4',
        size: 1024,
      };

      const entity = { id: 'uuid-2', ...dto, createdAt: new Date() } as Video;
      jest.spyOn(repository, 'create').mockReturnValue(entity);
      jest.spyOn(repository, 'save').mockResolvedValue(entity);

      await service.create(dto);

      expect(repository.create).toHaveBeenCalledWith(dto);
    });
  });
});
