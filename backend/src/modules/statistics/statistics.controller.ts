import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiForbiddenResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole as R } from '../../common/enums';
import { StatisticsOverviewQueryDto, StatisticsQueryDto } from './dto/statistics-query.dto';
import { StatisticsService } from './statistics.service';

@ApiTags('statistics')
@ApiBearerAuth()
@ApiForbiddenResponse({ description: 'FORBIDDEN_ROLE' })
@Roles(R.OPERATOR, R.COMMANDER, R.ADMIN)
@Controller('statistics')
export class StatisticsController {
  constructor(private readonly statistics: StatisticsService) {}

  @Get('overview')
  @ApiOkResponse({ description: 'Current KPI counts; see API contract §4.6' })
  overview(@Query() query: StatisticsOverviewQueryDto) {
    void query;
    return this.statistics.overview();
  }

  @Get('incidents-by-type')
  @ApiOkResponse({ description: 'data: [{typeId,typeCode,typeName,count}]' })
  byType(@Query() query: StatisticsQueryDto) {
    return this.statistics.byType(query.period);
  }

  @Get('incidents-timeline')
  @ApiOkResponse({ description: 'data: [{date: YYYY-MM-DD,count}], including empty days' })
  timeline(@Query() query: StatisticsQueryDto) {
    return this.statistics.timeline(query.period);
  }

  @Get('sla-breached')
  @ApiOkResponse({ description: 'data: [{kind,alertId?,incidentId?,dueAt,overdueMinutes}]' })
  breaches(@Query() query: StatisticsQueryDto) {
    return this.statistics.breaches(query.period);
  }

  @Get('response-times')
  @Roles(R.COMMANDER, R.ADMIN)
  @ApiOkResponse({
    description: 'Average stage minutes and SLA/false-alarm rates; null without samples',
  })
  responseTimes(@Query() query: StatisticsQueryDto) {
    return this.statistics.responseTimes(query.period);
  }
}
