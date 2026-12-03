import { hash } from 'bcryptjs';
import { In } from 'typeorm';
import { v7 as uuidv7 } from 'uuid';
import { UnitStatus, UnitType, UserRole } from '../../common/enums';
import { IncidentType } from '../../modules/incident-types/entities/incident-type.entity';
import { Unit } from '../../modules/units/entities/unit.entity';
import { User } from '../../modules/users/entities/user.entity';
import dataSource from '../data-source';

const incidentTypes = [
  { code: 'SECURITY', name: 'An ninh trật tự', suggestedUnitTypes: [UnitType.SECURITY] },
  {
    code: 'FIRE',
    name: 'Cháy nổ (PCCC)',
    suggestedUnitTypes: [UnitType.FIRE_FIGHTING, UnitType.SECURITY, UnitType.MEDICAL],
  },
  {
    code: 'MEDICAL',
    name: 'Y tế khẩn cấp',
    suggestedUnitTypes: [UnitType.MEDICAL, UnitType.SECURITY],
  },
  {
    code: 'INFRASTRUCTURE',
    name: 'Sự cố kỹ thuật/hạ tầng',
    suggestedUnitTypes: [UnitType.TECHNICAL, UnitType.SECURITY],
  },
  { code: 'OTHER', name: 'Khác', suggestedUnitTypes: [] },
] satisfies Pick<IncidentType, 'code' | 'name' | 'suggestedUnitTypes'>[];

// Keep IDs stable because unit names are not unique and can be edited.
const units = {
  securityA: {
    id: '01a23acc-2551-732a-bab1-ca305ce26bbb',
    name: 'Tổ bảo vệ A',
    type: UnitType.SECURITY,
    status: UnitStatus.AVAILABLE,
    area: 'Khu A — Cổng chính',
    latitude: 10.7625,
    longitude: 106.66,
  },
  securityB: {
    id: '01a23acc-2555-7345-8f28-8f28d202f991',
    name: 'Tổ bảo vệ B',
    type: UnitType.SECURITY,
    status: UnitStatus.AVAILABLE,
    area: 'Khu B — Nhà kho',
    latitude: 10.7635,
    longitude: 106.662,
  },
  fire: {
    id: '01a23acc-2555-7345-8f28-93db064c1763',
    name: 'Xe PCCC 1',
    type: UnitType.FIRE_FIGHTING,
    status: UnitStatus.AVAILABLE,
    area: 'Trạm PCCC',
    latitude: 10.764,
    longitude: 106.661,
  },
  medical: {
    id: '01a23acc-2555-7345-8f28-9654804674f7',
    name: 'Tổ y tế',
    type: UnitType.MEDICAL,
    status: UnitStatus.AVAILABLE,
    area: 'Phòng y tế',
    latitude: 10.763,
    longitude: 106.6605,
  },
  technical: {
    id: '01a23acc-2556-7066-8681-0f57154bad0b',
    name: 'Tổ kỹ thuật',
    type: UnitType.TECHNICAL,
    status: UnitStatus.OFFLINE,
    area: 'Xưởng bảo trì',
    latitude: 10.762,
    longitude: 106.6615,
  },
} satisfies Record<
  string,
  Pick<Unit, 'id' | 'name' | 'type' | 'status' | 'area' | 'latitude' | 'longitude'>
>;

const accounts = [
  { email: 'admin', fullName: 'Quản trị viên', role: UserRole.ADMIN },
  { email: 'commander', fullName: 'Chỉ huy', role: UserRole.COMMANDER },
  { email: 'operator1', fullName: 'Điều phối viên 1', role: UserRole.OPERATOR },
  { email: 'operator2', fullName: 'Điều phối viên 2', role: UserRole.OPERATOR },
  {
    email: 'responder.security1',
    fullName: 'Bảo vệ A',
    role: UserRole.RESPONDER,
    unitId: units.securityA.id,
  },
  {
    email: 'responder.security2',
    fullName: 'Bảo vệ B',
    role: UserRole.RESPONDER,
    unitId: units.securityB.id,
  },
  {
    email: 'responder.fire',
    fullName: 'Ứng trực PCCC',
    role: UserRole.RESPONDER,
    unitId: units.fire.id,
  },
  {
    email: 'responder.medical',
    fullName: 'Ứng trực y tế',
    role: UserRole.RESPONDER,
    unitId: units.medical.id,
  },
  {
    email: 'responder.tech',
    fullName: 'Ứng trực kỹ thuật',
    role: UserRole.RESPONDER,
    unitId: units.technical.id,
  },
  { email: 'reporter1', fullName: 'Người báo cáo 1', role: UserRole.REPORTER },
  { email: 'reporter2', fullName: 'Người báo cáo 2', role: UserRole.REPORTER },
].map((account) => ({ ...account, email: `${account.email}@safeops.local` }));

async function seed(): Promise<void> {
  if (process.env.NODE_ENV === 'production') {
    console.error('Demo seed is disabled in production.');
    process.exitCode = 1;
    return;
  }

  try {
    await dataSource.initialize();
    await dataSource.transaction(async (manager) => {
      await manager
        .createQueryBuilder()
        .insert()
        .into(IncidentType)
        .values(
          incidentTypes.map((type, displayOrder) => ({ ...type, id: uuidv7(), displayOrder })),
        )
        .orIgnore()
        .execute();

      await manager
        .createQueryBuilder()
        .insert()
        .into(Unit)
        .values(Object.values(units))
        .orIgnore()
        .execute();

      const users = manager.getRepository(User);
      const existing = await users.find({
        select: { email: true },
        where: { email: In(accounts.map((account) => account.email)) },
        withDeleted: true,
      });
      const existingEmails = new Set(existing.map((user) => user.email));
      const missing = accounts.filter((account) => !existingEmails.has(account.email));
      if (missing.length > 0) {
        const records = await Promise.all(
          missing.map(async (account) => ({
            ...account,
            id: uuidv7(),
            passwordHash: await hash(
              `${account.role[0]}${account.role.slice(1).toLowerCase()}@123`,
              10,
            ),
          })),
        );
        await users.createQueryBuilder().insert().values(records).orIgnore().execute();
      }
    });
    console.info('SafeOps demo seed completed.');
  } finally {
    if (dataSource.isInitialized) await dataSource.destroy();
  }
}
void seed().catch(() => {
  console.error('Seed failed: check the database connection and run the migrations first.');
  process.exitCode = 1;
});
