import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

export class AddManifestUrl1747000000000 implements MigrationInterface {
  name = 'AddManifestUrl1747000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.addColumn(
      'videos',
      new TableColumn({
        name: 'manifestUrl',
        type: 'varchar',
        isNullable: true,
        default: null,
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumn('videos', 'manifestUrl');
  }
}
