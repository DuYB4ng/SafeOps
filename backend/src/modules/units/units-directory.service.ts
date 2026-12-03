import { Injectable, Module, UnprocessableEntityException } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { Unit } from './entities/unit.entity';

// E2 account assignment only. Dispatch, status and CRUD belong to E5.
@Injectable()
export class UnitsDirectoryService {
  constructor(private readonly db: DataSource) {}

  async requireUnit(id: string, manager: EntityManager): Promise<void> {
    const unit = await manager.getRepository(Unit).findOne({
      where: { id },
      lock: { mode: 'pessimistic_read' },
    });
    if (!unit)
      throw new UnprocessableEntityException({
        code: 'INVALID_UNIT',
        message: 'Choose an existing unit',
      });
  }

  options() {
    return this.db
      .getRepository(Unit)
      .find({ select: { id: true, name: true, type: true }, order: { name: 'ASC', id: 'ASC' } });
  }
}

@Module({ providers: [UnitsDirectoryService], exports: [UnitsDirectoryService] })
export class UnitsDirectoryModule {}
