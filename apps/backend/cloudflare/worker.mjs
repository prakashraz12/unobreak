import 'reflect-metadata';
import { DurableObject } from 'cloudflare:workers';
import { httpServerHandler } from 'cloudflare:node';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ExpressAdapter } from '@nestjs/platform-express';
import { IoAdapter } from '@nestjs/platform-socket.io';
import pg from 'pg';
import { Server } from 'socket.io';
import { BackendModule } from '../dist/backend.module.js';
import { SocketEngine } from './socket-engine.mjs';

class WorkerIoAdapter extends IoAdapter {
  constructor(app, engine) {
    super(app);
    this.engine = engine;
  }

  createIOServer(_port, options) {
    return new Server({ ...options, serveClient: false }).bind(this.engine);
  }
}

export class UnobreakBackend extends DurableObject {
  application;
  allowedOrigins = this.env.CORS_ORIGIN.split(',').map((origin) =>
    origin.trim(),
  );

  async bootstrap() {
    const engine = new SocketEngine();
    const app = await NestFactory.create(
      BackendModule.register(
        { driver: pg, migrationsRun: false, migrations: [], retryAttempts: 1 },
        { ai: this.env.AI, rateLimiter: this.env.CHAT_RATE_LIMITER },
      ),
      new ExpressAdapter(),
      { abortOnError: false, logger: ['error', 'warn'] },
    );
    app.enableCors({ origin: this.allowedOrigins, credentials: true });
    app.useGlobalPipes(new ValidationPipe({ whitelist: true }));
    app.useWebSocketAdapter(new WorkerIoAdapter(app, engine));
    await app.init();
    return { engine, http: httpServerHandler(app.getHttpServer()) };
  }

  async fetch(request) {
    const application = (this.application ??= this.bootstrap());
    let runtime;
    try {
      runtime = await application;
    } catch (error) {
      if (this.application === application) this.application = undefined;
      console.error('Backend startup failed', error);
      return new Response('Backend unavailable', { status: 503 });
    }
    if (new URL(request.url).pathname.replace(/\/$/, '') === '/socket.io') {
      return runtime.engine.attach(request, this.allowedOrigins);
    }
    return runtime.http.fetch(request);
  }
}

export default {
  fetch(request, env) {
    // The existing lobby and game timers share one server process.
    return env.BACKEND.getByName('unobreak').fetch(request);
  },
};
