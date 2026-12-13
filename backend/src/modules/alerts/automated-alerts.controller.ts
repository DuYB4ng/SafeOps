import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { ApiHeader, ApiTags, ApiUnauthorizedResponse } from '@nestjs/swagger';
import { Public } from '../../common/decorators/public.decorator';
import { ApiKeyGuard } from '../../common/guards/api-key.guard';
import { AlertIntakeService } from './alert-intake.service';
import { CreateAutomatedAlertDto } from './dto/create-automated-alert.dto';

@ApiTags('alerts')
@Controller('alerts')
export class AutomatedAlertsController {
  constructor(private readonly alerts: AlertIntakeService) {}

  @Post('automated')
  @Public()
  @UseGuards(ApiKeyGuard)
  @ApiHeader({ name: 'x-api-key', required: true })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid API key' })
  create(@Body() input: CreateAutomatedAlertDto) {
    return this.alerts.createAutomated(input);
  }
}
