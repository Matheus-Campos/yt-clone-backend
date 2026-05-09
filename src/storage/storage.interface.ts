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
}
