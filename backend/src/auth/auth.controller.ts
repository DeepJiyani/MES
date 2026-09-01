import { Controller, Post, Body, HttpCode, HttpStatus, Res, Get, Req, UseGuards } from '@nestjs/common';
import { AuthService } from './auth.service';
import { LoginDto } from './login.dto';
import type { Response, Request } from 'express';
import { Public } from './public.decorator';
import { JwtAuthGuard } from './jwt-auth.guard';
import { CurrentUser } from './current-user.decorator';
import { ConfigService } from '@nestjs/config';

@Controller('auth')
export class AuthController {
  constructor(
    private authService: AuthService,
    private configService: ConfigService,
  ) {}

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(
    @Body() loginDto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const ipAddress = (req.headers['x-forwarded-for'] as string) || req.ip;
    const deviceInfo = req.headers['user-agent'];

    const user = await this.authService.validateUser(loginDto, ipAddress, deviceInfo);
    const result = await this.authService.login(user);

    const isProd = this.configService.get('NODE_ENV') === 'production';
    const cookieMaxAge = 365 * 24 * 60 * 60 * 1000;

    res.cookie('access_token', result.access_token, {
      httpOnly: true,
      secure: isProd,
      sameSite: 'lax',
      maxAge: cookieMaxAge,
    });

    res.cookie('refresh_token', result.refresh_token, {
      httpOnly: true,
      secure: isProd,
      sameSite: 'lax',
      maxAge: cookieMaxAge,
    });

    const isMobileClient = req.headers['x-client-type'] === 'mobile';

    if (isMobileClient) {
      return {
        user: result.user,
        access_token: result.access_token,
        refresh_token: result.refresh_token,
      };
    }

    return { user: result.user };
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    let token = req.cookies['refresh_token'];
    if (!token && req.headers.authorization?.startsWith('Bearer ')) {
      token = req.headers.authorization.substring(7);
    }

    const result = await this.authService.refresh(token);

    const isProd = this.configService.get('NODE_ENV') === 'production';
    const cookieMaxAge = 365 * 24 * 60 * 60 * 1000;

    res.cookie('access_token', result.access_token, {
      httpOnly: true,
      secure: isProd,
      sameSite: 'lax',
      maxAge: cookieMaxAge,
    });

    res.cookie('refresh_token', result.refresh_token, {
      httpOnly: true,
      secure: isProd,
      sameSite: 'lax',
      maxAge: cookieMaxAge,
    });

    const isMobileClient = req.headers['x-client-type'] === 'mobile';
    if (isMobileClient) {
      return {
        user: result.user,
        access_token: result.access_token,
        refresh_token: result.refresh_token,
      };
    }

    return { user: result.user };
  }

  @UseGuards(JwtAuthGuard)
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  async logout(@CurrentUser() user: any, @Res({ passthrough: true }) res: Response) {
    if (user?.userId) {
      await this.authService.logout(user.userId);
    }
    res.clearCookie('access_token');
    res.clearCookie('refresh_token');
    return { message: 'Logged out successfully' };
  }

  @UseGuards(JwtAuthGuard)
  @Get('me')
  getProfile(@CurrentUser() user: any) {
    return {
      id: user.userId,
      userId: user.userId,
      username: user.username,
      role: user.role,
      permissions: user.permissions || [],
    };
  }
}
