import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { Channel, ChannelModel, connect } from 'amqplib';

@Injectable()
export class QueueService implements OnModuleInit, OnModuleDestroy {
  private conn!: ChannelModel;
  private ch!: Channel;

  async onModuleInit(): Promise<void> {
    const url = process.env.RABBITMQ_URL || 'amqp://localhost:5672';
    this.conn = await connect(url);
    this.ch = await this.conn.createChannel();
    await this.ch.assertExchange('videos.upload.completed', 'fanout', {
      durable: true,
    });
  }

  async onModuleDestroy(): Promise<void> {
    await this.ch?.close();
    await this.conn?.close();
  }

  publish(exchange: string, routingKey: string, payload: object): boolean {
    return this.ch.publish(
      exchange,
      routingKey,
      Buffer.from(JSON.stringify(payload)),
      { persistent: true },
    );
  }
}
