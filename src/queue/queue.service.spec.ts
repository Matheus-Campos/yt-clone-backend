import { Test, TestingModule } from '@nestjs/testing';
import { QueueService } from './queue.service';
import * as amqp from 'amqplib';

jest.mock('amqplib', () => ({
  connect: jest.fn(),
}));

describe('QueueService', () => {
  let service: QueueService;
  let channel: {
    assertExchange: jest.Mock;
    assertQueue: jest.Mock;
    bindQueue: jest.Mock;
    consume: jest.Mock;
    publish: jest.Mock;
    ack: jest.Mock;
    nack: jest.Mock;
    close: jest.Mock;
  };
  let conn: { createChannel: jest.Mock; close: jest.Mock };

  beforeEach(async () => {
    channel = {
      assertExchange: jest.fn().mockResolvedValue(undefined),
      assertQueue: jest.fn().mockResolvedValue(undefined),
      bindQueue: jest.fn().mockResolvedValue(undefined),
      consume: jest.fn().mockResolvedValue(undefined),
      publish: jest.fn().mockReturnValue(true),
      ack: jest.fn(),
      nack: jest.fn(),
      close: jest.fn().mockResolvedValue(undefined),
    };

    conn = {
      createChannel: jest.fn().mockResolvedValue(channel),
      close: jest.fn().mockResolvedValue(undefined),
    };

    (amqp.connect as jest.Mock).mockResolvedValue(conn);

    const module: TestingModule = await Test.createTestingModule({
      providers: [QueueService],
    }).compile();

    service = module.get(QueueService);
  });

  describe('onModuleInit', () => {
    it('declares the exchange, queue, and binding upfront', async () => {
      await service.onModuleInit();

      expect(amqp.connect).toHaveBeenCalledWith('amqp://localhost:5672');
      expect(channel.assertExchange).toHaveBeenCalledWith(
        'videos.upload.completed',
        'fanout',
        { durable: true },
      );
      expect(channel.assertQueue).toHaveBeenCalledWith('videos.transcode', {
        durable: true,
      });
      expect(channel.bindQueue).toHaveBeenCalledWith(
        'videos.transcode',
        'videos.upload.completed',
        '',
      );
    });
  });

  describe('onModuleDestroy', () => {
    it('closes channel and connection', async () => {
      await service.onModuleInit();
      await service.onModuleDestroy();

      expect(channel.close).toHaveBeenCalled();
      expect(conn.close).toHaveBeenCalled();
    });
  });

  describe('publish', () => {
    it('publishes the serialized payload to the given exchange', async () => {
      await service.onModuleInit();

      service.publish('videos.upload.completed', '', {
        videoId: 'uuid-1',
        key: 'uuid-1/original',
      });

      expect(channel.publish).toHaveBeenCalledWith(
        'videos.upload.completed',
        '',
        expect.any(Buffer),
        { persistent: true },
      );

      const buffer = channel.publish.mock.calls[0][2];
      expect(JSON.parse(buffer.toString())).toEqual({
        videoId: 'uuid-1',
        key: 'uuid-1/original',
      });
    });
  });

  describe('consume', () => {
    it('starts consuming and calls the handler with the parsed message', async () => {
      // Reset counters after onModuleInit so we can isolate consume's calls
      await service.onModuleInit();
      channel.assertQueue.mockClear();
      channel.bindQueue.mockClear();

      const handler = jest.fn().mockResolvedValue(undefined);

      channel.consume.mockImplementation(
        (_queue: string, cb: (msg: unknown) => void) => {
          cb({ content: Buffer.from(JSON.stringify({ videoId: 'uuid-2' })) });
        },
      );

      await service.consume(
        'videos.transcode',
        'videos.upload.completed',
        handler,
      );

      // Still safe to re-assert (idempotent in RabbitMQ)
      expect(channel.assertQueue).toHaveBeenCalled();
      expect(channel.bindQueue).toHaveBeenCalled();
      expect(handler).toHaveBeenCalledWith({ videoId: 'uuid-2' });
    });
  });
});
