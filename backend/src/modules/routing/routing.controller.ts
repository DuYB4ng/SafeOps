import { Controller, Get, Header, Param, Query, StreamableFile } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiProduces,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole as R } from '../../common/enums';
import {
  RoutingDirectionsQueryDto,
  RoutingEmptyQueryDto,
  TrafficTileParamsDto,
} from './dto/routing.dto';
import { RoutingService } from './routing.service';

@ApiTags('routing')
@ApiBearerAuth()
@ApiBadRequestResponse({ description: 'VALIDATION_FAILED' })
@ApiForbiddenResponse({ description: 'FORBIDDEN_ROLE' })
@Roles(R.OPERATOR, R.COMMANDER, R.ADMIN, R.RESPONDER)
@Controller('routing')
export class RoutingController {
  constructor(private readonly routing: RoutingService) {}

  @Get('status')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ description: 'TomTom live traffic configuration status' })
  status(@Query() query: RoutingEmptyQueryDto) {
    void query;
    return this.routing.getStatus();
  }

  @Get('directions')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @Header('Cache-Control', 'private, max-age=30')
  @ApiOkResponse({ description: 'Live traffic route geometry, ETA and congestion delay' })
  @ApiUnprocessableEntityResponse({ description: 'INVALID_ROUTE_POINTS or ROUTE_NOT_FOUND' })
  @ApiServiceUnavailableResponse({ description: 'TRAFFIC_ROUTING_UNAVAILABLE' })
  directions(@Query() query: RoutingDirectionsQueryDto) {
    return this.routing.getDirections(query);
  }

  @Get('traffic-tiles/:z/:x/:y')
  @Header('Cache-Control', 'private, max-age=60')
  @ApiProduces('image/png')
  @ApiOkResponse({ description: '256x256 PNG TomTom Traffic Flow tile' })
  @ApiServiceUnavailableResponse({ description: 'TRAFFIC_ROUTING_UNAVAILABLE' })
  async trafficTile(
    @Param() params: TrafficTileParamsDto,
    @Query() query: RoutingEmptyQueryDto,
  ): Promise<StreamableFile> {
    void query;
    const buffer = await this.routing.getTrafficTile(params.z, params.x, params.y);
    return new StreamableFile(buffer, { type: 'image/png' });
  }
}
