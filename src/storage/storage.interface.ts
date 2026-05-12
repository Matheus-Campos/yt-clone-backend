export interface MultipartInit {
  uploadId: string;
  key: string;
}

export interface UploadedPart {
  partNumber: number;
  etag: string;
}

export abstract class StorageService {
  abstract generateUploadUrl(
    key: string,
    contentType: string,
    expiresIn?: number,
  ): Promise<string>;

  abstract initiateMultipartUpload(
    key: string,
    contentType: string,
  ): Promise<MultipartInit>;

  abstract generatePartUploadUrl(
    key: string,
    uploadId: string,
    partNumber: number,
    expiresIn?: number,
  ): Promise<string>;

  abstract completeMultipartUpload(
    key: string,
    uploadId: string,
    parts: UploadedPart[],
  ): Promise<void>;

  abstract downloadToFile(key: string, destPath: string): Promise<void>;

  abstract uploadLocalFile(
    key: string,
    localPath: string,
    contentType: string,
  ): Promise<void>;

  abstract objectExists(key: string): Promise<boolean>;

  abstract uploadBuffer(
    key: string,
    body: Buffer,
    contentType: string,
  ): Promise<void>;

  abstract getObjectUrl(key: string): string;
}
