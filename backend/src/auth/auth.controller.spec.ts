import { Test, TestingModule } from '@nestjs/testing';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { ConfigService } from '@nestjs/config';

describe('AuthController', () => {
  let controller: AuthController;
  let authService: AuthService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        {
          provide: AuthService,
          useValue: {
            validateUser: jest.fn().mockResolvedValue({ id: 'u1', username: 'admin', roleCode: 'MILL_MASTER' }),
            login: jest.fn().mockResolvedValue({
              access_token: 'at_123',
              refresh_token: 'rt_456',
              user: { id: 'u1', username: 'admin', role: 'MILL_MASTER' },
            }),
            logout: jest.fn().mockResolvedValue(true),
          },
        },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn().mockReturnValue('development'),
          },
        },
      ],
    }).compile();

    controller = module.get<AuthController>(AuthController);
    authService = module.get<AuthService>(AuthService);
  });

  it('should NOT return access_token or refresh_token in JSON for web login (Test 20)', async () => {
    const res: any = { cookie: jest.fn() };
    const req: any = { headers: {} };

    const body = await controller.login({ username: 'admin', password: 'password' }, req, res);

    expect(body).toEqual({
      user: { id: 'u1', username: 'admin', role: 'MILL_MASTER' },
    });
    expect((body as any).access_token).toBeUndefined();
    expect((body as any).refresh_token).toBeUndefined();

    expect(res.cookie).toHaveBeenCalledWith('access_token', 'at_123', expect.any(Object));
    expect(res.cookie).toHaveBeenCalledWith('refresh_token', 'rt_456', expect.any(Object));
  });

  it('should return tokens in JSON for mobile client explicitly', async () => {
    const res: any = { cookie: jest.fn() };
    const req: any = { headers: { 'x-client-type': 'mobile' } };

    const body = await controller.login({ username: 'admin', password: 'password' }, req, res);

    expect(body).toHaveProperty('access_token');
    expect(body).toHaveProperty('refresh_token');
  });
});
