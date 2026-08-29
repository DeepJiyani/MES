import { Module, Global } from '@nestjs/common';
import { PlanningGateway } from './planning.gateway';
import { WsJwtGuard } from './ws-jwt.guard';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';

@Global()
@Module({
  imports: [
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.get<string>('JWT_SECRET')!,
      }),
    }),
  ],
  providers: [PlanningGateway, WsJwtGuard],
  exports: [PlanningGateway],
})
export class NotificationsModule {}
