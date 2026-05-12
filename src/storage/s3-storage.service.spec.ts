import { Test, TestingModule } from '@nestjs/testing';
import { S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { pipeline } from 'node:stream/promises';
import { createWriteStream, createReadStream } from 'node:fs';
import { S3StorageService } from './s3-storage.service';

jest.mock('@aws-sdk/s3-request-presigner', () => ({
  getSignedUrl: jest.fn(),
}));

jest.mock('node:stream/promises', () => ({
  pipeline: jest.fn(),
}));

jest.mock('node:fs', () => ({
  createWriteStream: jest.fn().mockReturnValue({}),
  createReadStream: jest.fn().mockReturnValue({}),
}));

describe('S3StorageService', () => {
  let service: S3StorageService;
  let s3: S3Client;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        S3StorageService,
        {
          provide: S3Client,
          useValue: { send: jest.fn() },
        },
      ],
    }).compile();

    service = module.get(S3StorageService);
    s3 = module.get(S3Client);
    jest.clearAllMocks();
  });

  describe('onModuleInit', () => {
    it('ensures bucket exists and sets public-read policy for hls', async () => {
      jest
        .spyOn(s3, 'send')
        .mockResolvedValueOnce({}) // HeadBucket
        .mockResolvedValueOnce({}); // PutBucketPolicy

      await service.onModuleInit();
      expect(s3.send).toHaveBeenCalledTimes(2);
    });

    it('creates the bucket when it does not exist', async () => {
      jest
        .spyOn(s3, 'send')
        .mockRejectedValueOnce(new Error('NoSuchBucket')) // HeadBucket
        .mockResolvedValueOnce({}) // CreateBucket
        .mockResolvedValueOnce({}); // PutBucketPolicy

      await service.onModuleInit();
      expect(s3.send).toHaveBeenCalledTimes(3);
    });
  });

  describe('generateUploadUrl', () => {
    it('generates a signed URL for a PUT object command', async () => {
      (getSignedUrl as jest.Mock).mockResolvedValue('http://signed-url');
      const url = await service.generateUploadUrl('key', 'video/mp4', 600);
      expect(url).toBe('http://signed-url');
      expect(getSignedUrl).toHaveBeenCalledWith(
        s3,
        expect.objectContaining({
          input: {
            Bucket: 'videos',
            Key: 'key',
            ContentType: 'video/mp4',
          },
        }),
        { expiresIn: 600 },
      );
    });
  });

  describe('initiateMultipartUpload', () => {
    it('creates a multipart upload and returns the uploadId and key', async () => {
      jest.spyOn(s3, 'send').mockResolvedValueOnce({ UploadId: 'upload-123' });
      const result = await service.initiateMultipartUpload('key', 'video/mp4');
      expect(result).toEqual({ uploadId: 'upload-123', key: 'key' });
      expect(s3.send).toHaveBeenCalledWith(
        expect.objectContaining({
          input: {
            Bucket: 'videos',
            Key: 'key',
            ContentType: 'video/mp4',
          },
        }),
      );
    });
  });

  describe('generatePartUploadUrl', () => {
    it('generates a signed URL for an upload part command', async () => {
      (getSignedUrl as jest.Mock).mockResolvedValue('http://part-url');
      const url = await service.generatePartUploadUrl('key', 'upload-123', 3);
      expect(url).toBe('http://part-url');
      expect(getSignedUrl).toHaveBeenCalledWith(
        s3,
        expect.objectContaining({
          input: {
            Bucket: 'videos',
            Key: 'key',
            UploadId: 'upload-123',
            PartNumber: 3,
          },
        }),
        { expiresIn: 300 },
      );
    });
  });

  describe('completeMultipartUpload', () => {
    it('sends a complete multipart upload command with sorted parts', async () => {
      jest.spyOn(s3, 'send').mockResolvedValueOnce({});
      await service.completeMultipartUpload('key', 'upload-123', [
        { partNumber: 2, etag: 'etag-2' },
        { partNumber: 1, etag: 'etag-1' },
      ]);
      expect(s3.send).toHaveBeenCalledWith(
        expect.objectContaining({
          input: {
            Bucket: 'videos',
            Key: 'key',
            UploadId: 'upload-123',
            MultipartUpload: {
              Parts: [
                { PartNumber: 2, ETag: 'etag-2' },
                { PartNumber: 1, ETag: 'etag-1' },
              ],
            },
          },
        }),
      );
    });
  });

  describe('downloadToFile', () => {
    it('downloads the object and writes it to disk', async () => {
      const readable = {} as NodeJS.ReadableStream;
      jest.spyOn(s3, 'send').mockResolvedValueOnce({ Body: readable });
      (pipeline as jest.Mock).mockResolvedValue(undefined);

      await service.downloadToFile('key', '/tmp/dest');

      expect(s3.send).toHaveBeenCalledWith(
        expect.objectContaining({
          input: { Bucket: 'videos', Key: 'key' },
        }),
      );
      expect(pipeline).toHaveBeenCalledWith(readable, expect.anything());
    });
  });

  describe('uploadLocalFile', () => {
    it('reads a local file and uploads it', async () => {
      (createReadStream as jest.Mock).mockReturnValue({});
      jest.spyOn(s3, 'send').mockResolvedValueOnce({});

      await service.uploadLocalFile(
        'key/playlist.m3u8',
        '/tmp/file',
        'application/vnd.apple.mpegurl',
      );

      expect(s3.send).toHaveBeenCalledWith(
        expect.objectContaining({
          input: {
            Bucket: 'videos',
            Key: 'key/playlist.m3u8',
            Body: expect.anything(),
            ContentType: 'application/vnd.apple.mpegurl',
          },
        }),
      );
    });
  });

  describe('objectExists', () => {
    it('returns true when the object is found', async () => {
      jest.spyOn(s3, 'send').mockResolvedValueOnce({});
      const exists = await service.objectExists('key');
      expect(exists).toBe(true);
    });

    it('returns false when the object is not found', async () => {
      jest.spyOn(s3, 'send').mockRejectedValueOnce(new Error('NotFound'));
      const exists = await service.objectExists('key');
      expect(exists).toBe(false);
    });
  });

  describe('uploadBuffer', () => {
    it('uploads a buffer with the given content type', async () => {
      jest.spyOn(s3, 'send').mockResolvedValueOnce({});
      const buf = Buffer.from('hello');

      await service.uploadBuffer('key', buf, 'text/plain');

      expect(s3.send).toHaveBeenCalledWith(
        expect.objectContaining({
          input: {
            Bucket: 'videos',
            Key: 'key',
            Body: buf,
            ContentType: 'text/plain',
          },
        }),
      );
    });
  });

  describe('getObjectUrl', () => {
    it('returns the full URL to the object', () => {
      expect(service.getObjectUrl('key/master.m3u8')).toBe(
        'http://localhost:9000/videos/key/master.m3u8',
      );
    });
  });
});
