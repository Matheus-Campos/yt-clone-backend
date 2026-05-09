import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

export class AddStatusAndUpdatedAt1746816000000 implements MigrationInterface {
  name = 'AddStatusAndUpdatedAt1746816000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.addColumn(
      'videos',
      new TableColumn({
        name: 'status',
        type: 'enum',
        enum: ['pending', 'uploaded', 'processed'],
        default: "'pending'",
      }),
    );

    await queryRunner.addColumn(
      'videos',
      new TableColumn({
        name: 'updatedAt',
        type: 'timestamptz',
        default: 'now()',
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumn('videos', 'updatedAt');
    await queryRunner.dropColumn('videos', 'status');
  }
}
