import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Socket } from 'socket.io';

@Injectable()
export class WsJwtGuard implements CanActivate {
  constructor(private jwtService: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const client: Socket = context.switchToWs().getClient<Socket>();
    return this.validateToken(client);
  }

  async validateToken(client: Socket): Promise<boolean> {
    try {
      const cookieHeader = client.handshake.headers.cookie;
      if (!cookieHeader) {
        client.disconnect(true);
        return false;
      }
      
      const cookies = cookieHeader.split(';').reduce((res: any, c: string) => {
        const trimmed = c.trim();
        const idx = trimmed.indexOf('=');
        if (idx !== -1) {
          const key = decodeURIComponent(trimmed.slice(0, idx).trim());
          const val = decodeURIComponent(trimmed.slice(idx + 1).trim());
          res[key] = val;
        }
        return res;
      }, {});

      const token = cookies['access_token'];
      if (!token) {
        client.disconnect(true);
        return false;
      }

      const payload = this.jwtService.verify(token);
      if (payload.token_type !== 'access') {
        client.disconnect(true);
        return false;
      }

      const allowedRoles = ['MILL_MASTER', 'PRODUCTION_PLANNER', 'LAB_ASSISTANT', 'MACHINE_OPERATOR'];
      if (!allowedRoles.includes(payload.role)) {
        client.disconnect(true);
        return false;
      }

      client.data.user = {
        userId: payload.sub,
        username: payload.username,
        role: payload.role,
      };

      return true;
    } catch (err) {
      client.disconnect(true);
      return false;
    }
  }
}
