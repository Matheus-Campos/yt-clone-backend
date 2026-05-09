import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { DataSource } from 'typeorm';

describe('VideosController (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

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
    size: 1048576,
  };

  interface VideoResponse {
    id: string;
    name: string;
    description: string;
    mimetype: string;
    size: number;
    createdAt: string;
  }

  describe('POST /videos', () => {
    it('returns 201 with the created video', async () => {
      const res = await request(app.getHttpServer())
        .post('/videos')
        .send(validVideo)
        .expect(201);

      const body = res.body as VideoResponse;
      expect(body).toMatchObject({
        name: validVideo.name,
        description: validVideo.description,
        mimetype: validVideo.mimetype,
        size: validVideo.size,
      });
      expect(body.id).toBeDefined();
      expect(body.createdAt).toBeDefined();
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

      const body = res.body as VideoResponse;
      expect(body.description).toBe('');
    });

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

      const body = res.body as Record<string, unknown> & VideoResponse;
      expect(body.hacker).toBeUndefined();
    });
  });
});
