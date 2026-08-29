import {
  WebSocketGateway,
  WebSocketServer,
  OnGatewayConnection,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { WsJwtGuard } from './ws-jwt.guard';

@WebSocketGateway({ namespace: '/planning', cors: { origin: true, credentials: true } })
export class PlanningGateway implements OnGatewayConnection {
  @WebSocketServer()
  server: Server;

  constructor(private wsJwtGuard: WsJwtGuard) {}

  async handleConnection(client: Socket) {
    const isValid = await this.wsJwtGuard.validateToken(client);
    if (!isValid) {
      return;
    }
    client.join('planning');
  }

  emitToRoom(room: string, event: string, payload: any) {
    this.server.to(room).emit(event, payload);
  }
}
