import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { Channel, ChannelModel, connect } from 'amqplib';
import { UPLOAD_COMPLETED_EXCHANGE, TRANSCODE_QUEUE } from './constants';

@Injectable()
export class QueueService implements OnModuleInit, OnModuleDestroy {
  private conn!: ChannelModel;
  private ch!: Channel;

  async onModuleInit(): Promise<void> {
    const url = process.env.RABBITMQ_URL || 'amqp://localhost:5672';
    this.conn = await connect(url);
    this.ch = await this.conn.createChannel();

    await this.ch.assertExchange(UPLOAD_COMPLETED_EXCHANGE, 'fanout', {
      durable: true,
    });

    await this.ch.assertQueue(TRANSCODE_QUEUE, { durable: true });
    await this.ch.bindQueue(TRANSCODE_QUEUE, UPLOAD_COMPLETED_EXCHANGE, '');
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

  async consume(
    queue: string,
    exchange: string,
    handler: (msg: object) => Promise<void>,
  ): Promise<void> {
    await this.ch.assertQueue(queue, { durable: true });
    await this.ch.bindQueue(queue, exchange, '');

    await this.ch.consume(queue, (msg) => {
      if (!msg) return;

      const body = JSON.parse(msg.content.toString()) as object;

      handler(body)
        .then(() => this.ch.ack(msg))
        .catch(() => this.ch.nack(msg, false, false));
    });
  }
}
