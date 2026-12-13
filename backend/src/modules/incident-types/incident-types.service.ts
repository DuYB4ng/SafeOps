import {
  ConflictException,
  ForbiddenException,
  HttpException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, QueryFailedError, Repository } from 'typeorm';
import { MissingClassificationError } from '../../common/errors/business.errors';
import { UserRole } from '../../common/enums';
import {
  CreateIncidentTypeDto,
  IncidentTypeQueryDto,
  UpdateIncidentTypeDto,
} from './dto/incident-type.dto';
import { IncidentType } from './entities/incident-type.entity';

@Injectable()
export class IncidentTypesService {
  constructor(@InjectRepository(IncidentType) private readonly types: Repository<IncidentType>) {}

  async requireActive(id: string, manager: EntityManager): Promise<IncidentType> {
    const item = await manager.getRepository(IncidentType).findOne({
      where: { id, isActive: true },
      lock: { mode: 'pessimistic_read' },
    });
    if (!item) throw new MissingClassificationError();
    return item;
  }

  list(query: IncidentTypeQueryDto, role: UserRole) {
    return this.safe(() => {
      const inactive = query.includeInactive === 'true' || query.isActive === 'false';
      if (inactive && role !== UserRole.ADMIN) throw new ForbiddenException();
      const isActive =
        query.isActive === undefined
          ? query.includeInactive === 'true'
            ? undefined
            : true
          : query.isActive === 'true';
      return this.types.find({
        where: isActive === undefined ? {} : { isActive },
        order: { displayOrder: 'ASC', code: 'ASC', id: 'ASC' },
      });
    });
  }

  detail(id: string, role: UserRole) {
    return this.safe(async () => {
      const item = await this.types.findOneBy({ id });
      if (!item || (!item.isActive && role !== UserRole.ADMIN))
        throw new NotFoundException('Incident type not found');
      return item;
    });
  }

  findActiveByCode(code: string) {
    return this.safe(async () => {
      const item = await this.types.findOneBy({ code, isActive: true });
      if (!item) throw new NotFoundException('Incident type not found');
      return item;
    });
  }

  create(input: CreateIncidentTypeDto) {
    return this.safe(() =>
      this.types.save(
        this.types.create({
          ...input,
          description: input.description ?? null,
          displayOrder: input.displayOrder ?? 0,
          isActive: input.isActive ?? true,
        }),
      ),
    );
  }

  update(id: string, input: UpdateIncidentTypeDto) {
    return this.safe(async () => {
      // UPDATE only supplied fields; concurrent patches do not overwrite unrelated fields.
      if (Object.values(input).some((value: unknown) => value !== undefined)) {
        const result = await this.types.update({ id }, input);
        if (!result.affected) throw new NotFoundException('Incident type not found');
      }
      return this.detail(id, UserRole.ADMIN);
    });
  }

  async deactivate(id: string): Promise<void> {
    await this.update(id, { isActive: false });
  }

  private async safe<T>(operation: () => Promise<T>): Promise<T> {
    try {
      return await operation();
    } catch (error: unknown) {
      if (error instanceof HttpException) throw error;
      if (error instanceof QueryFailedError) {
        const driver = error.driverError as { code?: string; constraint?: string };
        if (driver.code === '23505' && driver.constraint === 'UQ_incident_types_code')
          throw new ConflictException({
            code: 'INCIDENT_TYPE_CODE_EXISTS',
            message: 'Incident type code already exists',
          });
      }
      throw new InternalServerErrorException('Incident type operation failed');
    }
  }
}
