import { Test, TestingModule } from '@nestjs/testing';
import { S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { S3StorageService } from './s3-storage.service';

jest.mock('@aws-sdk/s3-request-presigner', () => ({
  getSignedUrl: jest.fn(),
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
    it('does nothing when the bucket already exists', async () => {
      jest.spyOn(s3, 'send').mockResolvedValueOnce({});
      await service.onModuleInit();
      expect(s3.send).toHaveBeenCalledTimes(1);
    });

    it('creates the bucket when it does not exist', async () => {
      jest.spyOn(s3, 'send').mockRejectedValueOnce(new Error('NoSuchBucket'));
      await service.onModuleInit();
      expect(s3.send).toHaveBeenCalledTimes(2);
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
});
