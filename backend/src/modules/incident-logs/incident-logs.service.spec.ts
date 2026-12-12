import { DataSource, EntityManager } from 'typeorm';
import { LogAction, LogActorType } from '../../common/enums';
import { IncidentLogsService } from './incident-logs.service';

describe('Incident audit transaction boundary', () => {
  const input = { incidentId: 'incident', actorId: 'actor', action: LogAction.STATUS_CHANGED };
  const insert = jest.fn<Promise<void>, [unknown]>();
  const repository = { create: (data: unknown) => data, insert };
  const getRepository = jest.fn(() => repository);
  const manager = (active: boolean) =>
    ({
      queryRunner: { isTransactionActive: active },
      getRepository,
    }) as unknown as EntityManager;
  const service = new IncidentLogsService({} as DataSource);

  beforeEach(() => {
    jest.clearAllMocks();
    insert.mockResolvedValue(undefined);
  });

  it('refuses non-transactional callers', async () => {
    await expect(service.record(manager(false), input)).rejects.toThrow('active transaction');
    expect(getRepository).not.toHaveBeenCalled();
  });

  it('uses only caller manager and INSERT, with safe actor classification', async () => {
    await service.record(manager(true), input);
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ actorType: LogActorType.USER }));
    await service.record(manager(true), { ...input, actorId: null });
    expect(insert).toHaveBeenLastCalledWith(
      expect.objectContaining({ actorType: LogActorType.SYSTEM }),
    );
  });

  it('propagates failure so caller rolls back business changes', async () => {
    insert.mockRejectedValue(new Error('audit unavailable'));
    await expect(service.record(manager(true), input)).rejects.toThrow('audit unavailable');
  });
});
