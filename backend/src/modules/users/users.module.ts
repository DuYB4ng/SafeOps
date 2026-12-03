import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from './entities/user.entity';
import { UsersService } from './users.service';
import { SessionsModule } from '../auth/sessions.service';
import { UnitsDirectoryModule } from '../units/units-directory.service';
import { UsersAdminService } from './users-admin.service';
import { UsersController } from './users.controller';

@Module({
  imports: [TypeOrmModule.forFeature([User]), SessionsModule, UnitsDirectoryModule],
  controllers: [UsersController],
  providers: [UsersService, UsersAdminService],
  exports: [UsersService],
})
export class UsersModule {}
