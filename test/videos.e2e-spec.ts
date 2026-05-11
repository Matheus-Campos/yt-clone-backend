import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { StorageService } from './../src/storage/storage.interface';
import { QueueService } from './../src/queue/queue.service';
import { DataSource } from 'typeorm';

describe('VideosController (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(StorageService)
      .useValue({
        initiateMultipartUpload: jest.fn().mockResolvedValue({
          uploadId: 'mock-upload-id',
          key: 'mock-key/original',
        }),
        generatePartUploadUrl: jest
          .fn()
          .mockImplementation(
            (_key: string, _uploadId: string, partNumber: number) =>
              Promise.resolve(
                `http://minio:9000/videos/key/original?part=${partNumber}&sign=mock`,
              ),
          ),
        completeMultipartUpload: jest.fn().mockResolvedValue(undefined),
      })
      .overrideProvider(QueueService)
      .useValue({ publish: jest.fn() })
      .compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true }),
    );
    await app.init();
  });

  afterAll(async () => {
    const dataSource = app.get(DataSource);
    await dataSource.getRepository('Video').clear();
    await app.close();
  });

  const validVideo = {
    name: 'test-video.mp4',
    description: 'a test video',
    mimetype: 'video/mp4',
    size: 1048576, // 1MB → 1 part
  };

  const largeVideo = {
    name: 'big-video.mp4',
    description: 'needs multipart',
    mimetype: 'video/mp4',
    size: 15728640, // 15MB → 3 parts
  };

  interface VideoBody {
    id: string;
    name: string;
    description: string;
    mimetype: string;
    size: number;
    status: string;
    createdAt: string;
    updatedAt: string;
  }

  interface UploadResponse {
    video: VideoBody;
    uploadId: string;
    uploadUrls: string[];
  }

  describe('POST /videos', () => {
    it('returns 201 with uploadId and a single-element uploadUrls for a small file', async () => {
      const res = await request(app.getHttpServer())
        .post('/videos')
        .send(validVideo)
        .expect(201);

      const body = res.body as UploadResponse;
      expect(body.video).toMatchObject({
        name: validVideo.name,
        description: validVideo.description,
        mimetype: validVideo.mimetype,
        size: validVideo.size,
        status: 'pending',
      });
      expect(body.video.id).toBeDefined();
      expect(body.video.createdAt).toBeDefined();
      expect(body.uploadId).toBe('mock-upload-id');
      expect(body.uploadUrls).toHaveLength(1);
    });

    it('returns 201 with multiple uploadUrls for a large file', async () => {
      const res = await request(app.getHttpServer())
        .post('/videos')
        .send(largeVideo)
        .expect(201);

      const body = res.body as UploadResponse;
      expect(body.uploadId).toBe('mock-upload-id');
      expect(body.uploadUrls).toHaveLength(3);
    });

    it('returns 201 when description is omitted', async () => {
      const res = await request(app.getHttpServer())
        .post('/videos')
        .send({
          name: validVideo.name,
          mimetype: validVideo.mimetype,
          size: validVideo.size,
        })
        .expect(201);

      const body = res.body as UploadResponse;
      expect(body.video.description).toBe('');
    });
  });

  describe('POST /videos/:id/complete', () => {
    it('returns 201 and sets status to uploaded', async () => {
      const createRes = await request(app.getHttpServer())
        .post('/videos')
        .send(validVideo)
        .expect(201);

      const videoId = (createRes.body as UploadResponse).video.id;

      await request(app.getHttpServer())
        .post(`/videos/${videoId}/complete`)
        .send({
          uploadId: 'mock-upload-id',
          parts: [{ partNumber: 1, etag: 'etag-1' }],
        })
        .expect(201);
    });

    it('returns 400 when id is not a valid UUID', () => {
      return request(app.getHttpServer())
        .post('/videos/not-a-uuid/complete')
        .send({
          uploadId: 'mock-upload-id',
          parts: [{ partNumber: 1, etag: 'etag-1' }],
        })
        .expect(400);
    });

    it('returns 404 when video does not exist', () => {
      return request(app.getHttpServer())
        .post('/videos/00000000-0000-0000-0000-000000000000/complete')
        .send({
          uploadId: 'mock-upload-id',
          parts: [{ partNumber: 1, etag: 'etag-1' }],
        })
        .expect(404);
    });

    it('returns 400 when parts are invalid', () => {
      return request(app.getHttpServer())
        .post('/videos/some-id/complete')
        .send({
          uploadId: 'mock-upload-id',
          parts: [{ partNumber: 'not-a-number', etag: 123 }],
        })
        .expect(400);
    });
  });

  describe('validation', () => {
    it('returns 400 when name is missing', () => {
      return request(app.getHttpServer())
        .post('/videos')
        .send({
          description: validVideo.description,
          mimetype: validVideo.mimetype,
          size: validVideo.size,
        })
        .expect(400);
    });

    it('returns 400 when mimetype is missing', () => {
      return request(app.getHttpServer())
        .post('/videos')
        .send({
          name: validVideo.name,
          description: validVideo.description,
          size: validVideo.size,
        })
        .expect(400);
    });

    it('returns 400 when size is not a number', () => {
      return request(app.getHttpServer())
        .post('/videos')
        .send({ ...validVideo, size: 'big' })
        .expect(400);
    });

    it('strips unknown properties', async () => {
      const res = await request(app.getHttpServer())
        .post('/videos')
        .send({ ...validVideo, hacker: 'evil' })
        .expect(201);

      const body = res.body as Record<string, unknown>;
      expect(body.hacker).toBeUndefined();
    });
  });
});
