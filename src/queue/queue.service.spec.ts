import { Test, TestingModule } from '@nestjs/testing';
import { QueueService } from './queue.service';
import * as amqp from 'amqplib';

jest.mock('amqplib', () => ({
  connect: jest.fn(),
}));

describe('QueueService', () => {
  let service: QueueService;
  let channel: { assertExchange: jest.Mock; publish: jest.Mock; close: jest.Mock };
  let conn: { createChannel: jest.Mock; close: jest.Mock };

  beforeEach(async () => {
    channel = {
      assertExchange: jest.fn().mockResolvedValue(undefined),
      publish: jest.fn().mockReturnValue(true),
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
    it('connects, creates a channel, and asserts the exchange', async () => {
      await service.onModuleInit();

      expect(amqp.connect).toHaveBeenCalledWith('amqp://localhost:5672');
      expect(conn.createChannel).toHaveBeenCalled();
      expect(channel.assertExchange).toHaveBeenCalledWith(
        'videos.upload.completed',
        'fanout',
        { durable: true },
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
});
