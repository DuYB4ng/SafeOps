import { INestApplicationContext } from '@nestjs/common';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { Server, ServerOptions } from 'socket.io';

export class SafeOpsIoAdapter extends IoAdapter {
  constructor(
    app: INestApplicationContext,
    private readonly origins: string[],
  ) {
    super(app);
  }

  createIOServer(port: number, options?: Partial<ServerOptions>): Server {
    return super.createIOServer(port, {
      ...options,
      cors: { origin: this.origins, credentials: true },
      // CORS alone covers polling, while this check also protects WebSocket upgrades.
      allowRequest: (
        request: { headers: { origin?: string } },
        done: (error: string | null, allowed: boolean) => void,
      ) => {
        const allowed = !request.headers.origin || this.origins.includes(request.headers.origin);
        done(allowed ? null : 'FORBIDDEN_ORIGIN', allowed);
      },
    }) as Server;
  }
}
