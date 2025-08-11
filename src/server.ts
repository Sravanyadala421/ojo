import express, { Application, Request, Response } from 'express';
import config from './config';
import database from './config/database';
import redis from './config/redis';
import { 
  applyMiddleware, 
  errorHandler, 
  notFoundHandler, 
  asyncHandler 
} from './middleware';

class Server {
  private app: Application;
  private port: number;

  constructor() {
    this.app = express();
    this.port = config.server.port;
    this.initializeMiddleware();
    this.initializeRoutes();
    this.initializeErrorHandling();
  }

  private initializeMiddleware(): void {
    applyMiddleware(this.app);
  }

  private initializeRoutes(): void {
    // Health check endpoint
    this.app.get('/health', asyncHandler(async (req: Request, res: Response) => {
      const dbHealth = await database.healthCheck();
      const redisHealth = await redis.healthCheck();
      
      const isHealthy = dbHealth.status === 'healthy' && redisHealth.status === 'healthy';
      
      res.status(isHealthy ? 200 : 503).json({
        status: isHealthy ? 'healthy' : 'unhealthy',
        timestamp: new Date().toISOString(),
        services: {
          database: dbHealth,
          redis: redisHealth,
        },
        version: process.env.npm_package_version || '1.0.0',
        environment: config.server.nodeEnv,
      });
    }));

    // API routes
    this.app.get('/api', (req: Request, res: Response) => {
      res.json({
        message: 'KnowIt API Server',
        version: '1.0.0',
        timestamp: new Date().toISOString(),
      });
    });

    // Authentication routes
    const authRoutes = require('./routes/auth').default;
    this.app.use('/api/auth', authRoutes);

    // User management routes
    const userRoutes = require('./routes/user').default;
    this.app.use('/api/user', userRoutes);

    // Search routes
    const searchRoutes = require('./routes/search').default;
    this.app.use('/api/search', searchRoutes);

    // Cache management routes
    const cacheRoutes = require('./routes/cache').default;
    this.app.use('/api/cache', cacheRoutes);
  }

  private initializeErrorHandling(): void {
    // 404 handler
    this.app.use(notFoundHandler);
    
    // Global error handler
    this.app.use(errorHandler);
  }

  public async start(): Promise<void> {
    try {
      // Connect to databases
      console.log('Connecting to databases...');
      await database.connect();
      await redis.connect();
      
      // Start server
      this.app.listen(this.port, config.server.host, () => {
        console.log(`
🚀 Server running on http://${config.server.host}:${this.port}
📊 Environment: ${config.server.nodeEnv}
🔗 Health check: http://${config.server.host}:${this.port}/health
📚 API docs: http://${config.server.host}:${this.port}/api
        `);
      });

      // Graceful shutdown handling
      this.setupGracefulShutdown();
      
    } catch (error) {
      console.error('Failed to start server:', error);
      process.exit(1);
    }
  }

  private setupGracefulShutdown(): void {
    const gracefulShutdown = async (signal: string) => {
      console.log(`\n${signal} received. Starting graceful shutdown...`);
      
      try {
        await database.disconnect();
        await redis.disconnect();
        console.log('Graceful shutdown completed');
        process.exit(0);
      } catch (error) {
        console.error('Error during graceful shutdown:', error);
        process.exit(1);
      }
    };

    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
    process.on('SIGINT', () => gracefulShutdown('SIGINT'));
  }
}

// Start server if this file is run directly
if (require.main === module) {
  const server = new Server();
  server.start().catch((error) => {
    console.error('Failed to start server:', error);
    process.exit(1);
  });
}

export default Server;