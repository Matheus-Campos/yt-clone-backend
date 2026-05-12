# yt-clone — backend

A study project replicating YouTube's upload and video processing pipeline. Users upload videos through presigned MinIO URLs, a message queue dispatches transcoding jobs, and FFmpeg produces HLS adaptive streams playable in any modern browser.

## Architecture

```
Client                    API                      MinIO                   RabbitMQ                Worker
  │                        │                        │                        │                       │
  ├─ POST /videos ────────►│                        │                        │                       │
  │◄── presigned URLs ─────┤                        │                        │                       │
  │                        │                        │                        │                       │
  ├─ PUT chunks ───────────────────────────────────►│                        │                       │
  │◄── ETags ───────────────────────────────────────┤                        │                       │
  │                        │                        │                        │                       │
  ├─ POST /complete ──────►│                        │                        │                       │
  │                        ├─ complete multipart ──►│                        │                       │
  │                        ├─ publish events ───────────────────────────────►│                       │
  │◄── 201 ────────────────┤                        │                        │                       │
  │                        │                        │                        ├─ deliver ────────────►│
  │                        │                        │                        │                       ├─ download original
  │                        │                        │                        │                       ├─ ffmpeg → HLS
  │                        │                        │                        │                       ├─ upload segments
  │                        │                        │                        │                       └─ mark processed
```

## Stack

| Layer | Technology |
|-------|-----------|
| Runtime | Node.js 22 |
| Framework | NestJS 11 |
| Language | TypeScript |
| Database | PostgreSQL 16 (TypeORM) |
| Object storage | MinIO (S3-compatible) |
| Message broker | RabbitMQ (AMQP) |
| Transcoding | FFmpeg (libx264 + HLS) |
| Queue library | amqplib |
| Validation | class-validator / class-transformer |
| Testing | Jest + Supertest |
| Container runtime | Docker Compose |

## Development

```bash
# Start infrastructure
docker compose up -d

# Install dependencies
yarn install

# Run migrations (automatic on startup with migrationsRun: true, run by the API only)

# Start API (port 3000)
yarn start:dev
```

## Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | /videos | List all videos (newest first) |
| GET | /videos/:id | Get a single video |
| POST | /videos | Create video record, return presigned upload URLs |
| POST | /videos/:id/complete | Complete multipart upload, trigger transcoding |

## Video processing pipeline

1. Client creates a video record via `POST /videos` — the backend calculates parts from file size (5MB each) and returns presigned PUT URLs
2. Client uploads chunks directly to MinIO, then calls `POST /videos/:id/complete`
3. Backend completes the S3 multipart upload and publishes 3 events to RabbitMQ (one per resolution: 240p, 720p, 1080p)
4. Worker picks up one resolution at a time (prefetch=1), downloads the original, runs FFmpeg with aligned keyframes, uploads HLS output to `{videoId}/hls/`
5. The last resolution to finish detects all 3 playlists exist, generates `master.m3u8`, and marks the video as `processed`
6. Frontend plays the video via Shaka Player using the manifest URL

## Testing

```bash
yarn test          # unit tests (42)
yarn test:e2e      # e2e tests (12, requires docker compose)
```

## AI-assisted development

This project was built with [Claude Code](https://claude.ai/code), using **DeepSeek v4 Pro** as the underlying model. The high-level architecture (NestJS + PostgreSQL + RabbitMQ + MinIO + FFmpeg) was designed beforehand. Claude Code wrote every line of code, while we collaborated on debugging, testing, and minor architecture decisions — such as sharing the same codebase for both the API and the worker via a multi-stage Dockerfile, and choosing MinIO as the S3-compatible object store.
