import { WsJwtGuard } from './ws-jwt.guard';
import { JwtService } from '@nestjs/jwt';
import { ExecutionContext } from '@nestjs/common';

describe('WsJwtGuard', () => {
  let guard: WsJwtGuard;
  let mockJwtService: any;

  beforeEach(() => {
    mockJwtService = {
      verify: jest.fn(),
    };
    guard = new WsJwtGuard(mockJwtService as unknown as JwtService);
  });

  function createMockSocket(cookieHeader?: string) {
    return {
      handshake: {
        headers: {
          cookie: cookieHeader,
        },
      },
      data: {} as Record<string, any>,
      disconnect: jest.fn(),
    };
  }

  it('should disconnect and return false if cookie header is missing', async () => {
    const socket = createMockSocket(undefined);
    const result = await guard.validateToken(socket as any);

    expect(result).toBe(false);
    expect(socket.disconnect).toHaveBeenCalledWith(true);
  });

  it('should disconnect and return false if access_token is missing in cookies', async () => {
    const socket = createMockSocket('other_cookie=xyz; user_id=123');
    const result = await guard.validateToken(socket as any);

    expect(result).toBe(false);
    expect(socket.disconnect).toHaveBeenCalledWith(true);
  });

  it('should correctly parse cookie values that contain "=" without truncating', async () => {
    const tokenWithEquals = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJmb28iOiJiYXI9YmF6In0=.signature==';
    const socket = createMockSocket(`access_token=${tokenWithEquals}; theme=dark`);

    mockJwtService.verify.mockReturnValue({
      sub: 'user-123',
      username: 'planner1',
      role: 'PRODUCTION_PLANNER',
      token_type: 'access',
    });

    const result = await guard.validateToken(socket as any);

    expect(mockJwtService.verify).toHaveBeenCalledWith(tokenWithEquals);
    expect(result).toBe(true);
    expect(socket.data.user).toEqual({
      userId: 'user-123',
      username: 'planner1',
      role: 'PRODUCTION_PLANNER',
    });
  });

  it('should reject if token_type is not "access" (e.g. refresh token)', async () => {
    const socket = createMockSocket('access_token=valid-jwt-token');

    mockJwtService.verify.mockReturnValue({
      sub: 'user-123',
      role: 'PRODUCTION_PLANNER',
      token_type: 'refresh',
    });

    const result = await guard.validateToken(socket as any);

    expect(result).toBe(false);
    expect(socket.disconnect).toHaveBeenCalledWith(true);
  });

  it('should reject if user role is not permitted for planning namespace', async () => {
    const socket = createMockSocket('access_token=valid-jwt-token');

    mockJwtService.verify.mockReturnValue({
      sub: 'user-123',
      role: 'GATE_CLERK', // Not in ['MILL_MASTER', 'PRODUCTION_PLANNER', 'LAB_ASSISTANT', 'MACHINE_OPERATOR']
      token_type: 'access',
    });

    const result = await guard.validateToken(socket as any);

    expect(result).toBe(false);
    expect(socket.disconnect).toHaveBeenCalledWith(true);
  });

  it('should allow permitted roles: MILL_MASTER, PRODUCTION_PLANNER, LAB_ASSISTANT, MACHINE_OPERATOR', async () => {
    const permittedRoles = ['MILL_MASTER', 'PRODUCTION_PLANNER', 'LAB_ASSISTANT', 'MACHINE_OPERATOR'];

    for (const role of permittedRoles) {
      const socket = createMockSocket('access_token=valid-jwt-token');
      mockJwtService.verify.mockReturnValue({
        sub: `user-${role}`,
        username: `user_${role}`,
        role,
        token_type: 'access',
      });

      const result = await guard.validateToken(socket as any);
      expect(result).toBe(true);
      expect(socket.data.user.role).toBe(role);
    }
  });

  it('canActivate delegates to validateToken', async () => {
    const socket = createMockSocket('access_token=valid-token');
    mockJwtService.verify.mockReturnValue({
      sub: 'user-1',
      username: 'planner',
      role: 'PRODUCTION_PLANNER',
      token_type: 'access',
    });

    const context = {
      switchToWs: () => ({
        getClient: () => socket,
      }),
    } as unknown as ExecutionContext;

    const result = await guard.canActivate(context);
    expect(result).toBe(true);
  });
});
