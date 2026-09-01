import { Controller, Get, Put, Post, Body, UseGuards, UseInterceptors, UploadedFile, BadRequestException } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { SettingsService } from './settings.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('settings')
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get()
  getSettings() {
    return this.settingsService.getAllSettings();
  }

  @Put()
  @Roles('MILL_MASTER')
  updateSettings(@Body() body: Record<string, any>) {
    return this.settingsService.updateSettings(body);
  }

  @Post('logo')
  @Roles('MILL_MASTER')
  @UseInterceptors(FileInterceptor('logo', {
    limits: { fileSize: 5 * 1024 * 1024 },
  }))
  async uploadLogo(@UploadedFile() file: any) {
    if (!file) {
      throw new BadRequestException('NO_FILE_UPLOADED');
    }
    const logoUrl = await this.settingsService.saveLogo(file);
    return { success: true, company_logo: logoUrl };
  }
}
