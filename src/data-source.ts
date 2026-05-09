import { DataSource } from 'typeorm';
import { Video } from './videos/video.entity';

export const AppDataSource = new DataSource({
  type: 'postgres',
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432', 10),
  username: process.env.DB_USER || 'app',
  password: process.env.DB_PASSWORD || 'app-password',
  database: process.env.DB_NAME || 'ytclone',
  entities: [Video],
  migrations: ['src/migrations/*.ts'],
});
