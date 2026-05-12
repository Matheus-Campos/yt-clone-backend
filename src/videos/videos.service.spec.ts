import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { StorageService } from '../storage/storage.interface';
import { QueueService } from '../queue/queue.service';
import { Video } from './video.entity';
import { VideosService } from './videos.service';
import { CreateVideoDto } from './dto/create-video.dto';

describe('VideosService', () => {
  let service: VideosService;
  let repository: Repository<Video>;
  let storageService: StorageService;
  let queueService: QueueService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        VideosService,
        {
          provide: getRepositoryToken(Video),
          useValue: {
            create: jest.fn(),
            save: jest.fn(),
            find: jest.fn(),
            findOneBy: jest.fn(),
          },
        },
        {
          provide: StorageService,
          useValue: {
            initiateMultipartUpload: jest.fn(),
            generatePartUploadUrl: jest.fn(),
            completeMultipartUpload: jest.fn(),
          },
        },
        {
          provide: QueueService,
          useValue: { publish: jest.fn() },
        },
      ],
    }).compile();

    service = module.get<VideosService>(VideosService);
    repository = module.get<Repository<Video>>(getRepositoryToken(Video));
    storageService = module.get<StorageService>(StorageService);
    queueService = module.get<QueueService>(QueueService);
  });

  const makeDto = (overrides?: Partial<CreateVideoDto>): CreateVideoDto => ({
    name: 'test.mp4',
    description: 'a test video',
    mimetype: 'video/mp4',
    size: 2048,
    ...overrides,
  });

  const makeEntity = (dto: CreateVideoDto): Video =>
    ({
      id: 'uuid-1',
      ...dto,
      status: 'pending',
      createdAt: new Date(),
      updatedAt: new Date(),
    }) as Video;

  describe('findAll', () => {
    it('returns videos ordered by newest first', async () => {
      const entities = [makeEntity(makeDto()), makeEntity(makeDto())];
      jest.spyOn(repository, 'find').mockResolvedValue(entities);

      const result = await service.findAll();

      expect(repository.find).toHaveBeenCalledWith({
        order: { createdAt: 'DESC' },
      });
      expect(result).toEqual(entities);
    });
  });

  describe('findOne', () => {
    it('returns the video when found', async () => {
      const entity = makeEntity(makeDto());
      jest.spyOn(repository, 'findOneBy').mockResolvedValue(entity);

      const result = await service.findOne('uuid-1');

      expect(repository.findOneBy).toHaveBeenCalledWith({ id: 'uuid-1' });
      expect(result).toEqual(entity);
    });

    it('throws NotFoundException when not found', async () => {
      jest.spyOn(repository, 'findOneBy').mockResolvedValue(null);

      await expect(service.findOne('uuid-1')).rejects.toThrow(
        'Video not found',
      );
    });
  });

  describe('create', () => {
    it('initiates multipart with 1 part for files <= 5MB', async () => {
      const dto = makeDto({ size: 1048576 }); // 1MB
      const entity = makeEntity(dto);
      jest.spyOn(repository, 'create').mockReturnValue(entity);
      jest.spyOn(repository, 'save').mockResolvedValue(entity);
      jest.spyOn(storageService, 'initiateMultipartUpload').mockResolvedValue({
        uploadId: 'upload-1',
        key: 'uuid-1/original',
      });
      jest
        .spyOn(storageService, 'generatePartUploadUrl')
        .mockResolvedValue('http://minio/part/1');

      const result = await service.create(dto);

      expect(storageService.initiateMultipartUpload).toHaveBeenCalled();
      expect(storageService.generatePartUploadUrl).toHaveBeenCalledTimes(1);
      expect(result).toEqual({
        video: entity,
        uploadId: 'upload-1',
        uploadUrls: ['http://minio/part/1'],
      });
    });

    it('initiates multipart with 3 parts for 15MB file', async () => {
      const dto = makeDto({ size: 15728640 }); // 15MB
      const entity = makeEntity(dto);
      jest.spyOn(repository, 'create').mockReturnValue(entity);
      jest.spyOn(repository, 'save').mockResolvedValue(entity);
      jest.spyOn(storageService, 'initiateMultipartUpload').mockResolvedValue({
        uploadId: 'upload-1',
        key: 'uuid-1/original',
      });
      jest
        .spyOn(storageService, 'generatePartUploadUrl')
        .mockResolvedValueOnce('http://minio/part/1')
        .mockResolvedValueOnce('http://minio/part/2')
        .mockResolvedValueOnce('http://minio/part/3');

      const result = await service.create(dto);

      expect(storageService.generatePartUploadUrl).toHaveBeenCalledTimes(3);
      expect(result.uploadUrls).toHaveLength(3);
      expect(result.uploadId).toBe('upload-1');
    });
  });

  describe('complete', () => {
    it('completes the multipart upload and sets status to uploaded', async () => {
      const entity = makeEntity(makeDto());
      jest.spyOn(repository, 'findOneBy').mockResolvedValue(entity);
      jest.spyOn(storageService, 'completeMultipartUpload').mockResolvedValue();
      jest
        .spyOn(repository, 'save')
        .mockResolvedValue({ ...entity, status: 'uploaded' } as Video);

      await service.complete('uuid-1', {
        uploadId: 'upload-1',
        parts: [
          { partNumber: 1, etag: 'etag-1' },
          { partNumber: 2, etag: 'etag-2' },
        ],
      });

      expect(storageService.completeMultipartUpload).toHaveBeenCalled();
      expect(repository.save).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'uploaded' }),
      );
      expect(queueService.publish).toHaveBeenCalledTimes(3);
      for (const resolution of ['240p', '720p', '1080p']) {
        expect(queueService.publish).toHaveBeenCalledWith(
          'videos.upload.completed',
          '',
          {
            videoId: 'uuid-1',
            key: 'uuid-1/original',
            mimetype: entity.mimetype,
            size: entity.size,
            resolution,
          },
        );
      }
    });

    it('throws NotFoundException when video does not exist', async () => {
      jest.spyOn(repository, 'findOneBy').mockResolvedValue(null);

      await expect(
        service.complete('nonexistent', {
          uploadId: 'upload-1',
          parts: [],
        }),
      ).rejects.toThrow('Video not found');
    });
  });
});
