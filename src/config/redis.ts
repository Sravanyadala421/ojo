import { createClient, RedisClientType } from 'redis';
import config from './index';

class RedisConnection {
  private static instance: RedisConnection;
  private client: RedisClientType | null = null;
  private isConnected: boolean = false;

  private constructor() {}

  public static getInstance(): RedisConnection {
    if (!RedisConnection.instance) {
      RedisConnection.instance = new RedisConnection();
    }
    return RedisConnection.instance;
  }

  public async connect(): Promise<void> {
    if (this.isConnected && this.client) {
      console.log('Redis already connected');
      return;
    }

    try {
      const clientOptions: any = {
        url: config.redis.url,
        database: config.redis.db,
        socket: {
          connectTimeout: 5000,
        },
      };

      if (config.redis.password) {
        clientOptions.password = config.redis.password;
      }

      this.client = createClient(clientOptions);

      // Handle connection events
      this.client.on('error', (error) => {
        console.error('Redis connection error:', error);
        this.isConnected = false;
      });

      this.client.on('connect', () => {
        console.log('Redis client connected');
      });

      this.client.on('ready', () => {
        console.log('Redis client ready');
        this.isConnected = true;
      });

      this.client.on('end', () => {
        console.log('Redis client disconnected');
        this.isConnected = false;
      });

      this.client.on('reconnecting', () => {
        console.log('Redis client reconnecting');
      });

      await this.client.connect();
      console.log(`Connected to Redis: ${config.redis.url}`);

    } catch (error) {
      console.error('Failed to connect to Redis:', error);
      this.isConnected = false;
      throw error;
    }
  }

  public async disconnect(): Promise<void> {
    if (!this.client) {
      return;
    }

    try {
      await this.client.quit();
      this.client = null;
      this.isConnected = false;
      console.log('Disconnected from Redis');
    } catch (error) {
      console.error('Error disconnecting from Redis:', error);
      throw error;
    }
  }

  public getClient(): RedisClientType {
    if (!this.client || !this.isConnected) {
      throw new Error('Redis client not connected');
    }
    return this.client;
  }

  public getConnectionStatus(): boolean {
    return this.isConnected && this.client !== null;
  }

  public async healthCheck(): Promise<{ status: string; details: any }> {
    try {
      if (!this.client) {
        throw new Error('Redis client not initialized');
      }

      const pingResult = await this.client.ping();
      const info = await this.client.info('server');
      
      return {
        status: 'healthy',
        details: {
          connected: this.isConnected,
          ping: pingResult,
          serverInfo: info.split('\r\n').slice(0, 5).join('\n') // First few lines of server info
        }
      };
    } catch (error) {
      return {
        status: 'unhealthy',
        details: {
          connected: this.isConnected,
          error: error instanceof Error ? error.message : 'Unknown error'
        }
      };
    }
  }

  // Cache utility methods
  public async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    const client = this.getClient();
    if (ttlSeconds) {
      await client.setEx(key, ttlSeconds, value);
    } else {
      await client.set(key, value);
    }
  }

  public async get(key: string): Promise<string | null> {
    const client = this.getClient();
    return await client.get(key);
  }

  public async del(key: string): Promise<number> {
    const client = this.getClient();
    return await client.del(key);
  }

  public async exists(key: string): Promise<number> {
    const client = this.getClient();
    return await client.exists(key);
  }

  public async setJson(key: string, value: any, ttlSeconds?: number): Promise<void> {
    await this.set(key, JSON.stringify(value), ttlSeconds);
  }

  public async getJson<T>(key: string): Promise<T | null> {
    const value = await this.get(key);
    return value ? JSON.parse(value) : null;
  }
}

export default RedisConnection.getInstance();