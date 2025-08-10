/**
 * Cache Manager Service
 * Handles Redis caching operations with MongoDB fallback and cache warming
 */

import RedisConnection from '../config/redis';
import { Cache, ICache } from '../models/Cache';
import { CacheKeys, CACHE_TTL, CacheExpiration } from '../utils/cacheKeys';

/**
 * Options for cache operations
 */
export interface CacheOptions {
  /** Time to live in seconds */
  ttl?: number;
  /** Cache priority level */
  priority?: 'low' | 'medium' | 'high' | 'critical';
  /** Tags for cache invalidation */
  tags?: string[];
  /** Whether to compress the data */
  compress?: boolean;
  /** Whether to store in MongoDB as fallback */
  fallbackToMongo?: boolean;
}

/**
 * Cache performance statistics
 */
export interface CacheStats {
  /** Number of cache hits */
  hits: number;
  /** Number of cache misses */
  misses: number;
  /** Hit rate percentage */
  hitRate: number;
  /** Total number of cached keys */
  totalKeys: number;
  /** Memory usage in bytes */
  memoryUsage: number;
  /** Average response time in milliseconds */
  avgResponseTime: number;
}

export class CacheManager {
  private redis = RedisConnection;
  private stats = {
    hits: 0,
    misses: 0,
    totalRequests: 0,
    responseTimeSum: 0
  };

  /**
   * Get data from cache (Redis first, MongoDB fallback)
   */
  async get<T>(key: string, options: { fallbackToMongo?: boolean } = {}): Promise<T | null> {
    const startTime = Date.now();

    try {
      // Validate key
      if (!key || typeof key !== 'string') {
        throw new Error('Invalid cache key provided');
      }

      // Try Redis first
      const redisData = await this.redis.getJson<T>(key);
      if (redisData !== null) {
        this.recordHit(Date.now() - startTime);
        return redisData;
      }

      // Fallback to MongoDB if enabled
      if (options.fallbackToMongo !== false) {
        const mongoData = await this.getFromMongo<T>(key);
        if (mongoData) {
          // Restore to Redis with remaining TTL
          await this.restoreToRedis(key, mongoData);
          this.recordHit(Date.now() - startTime);
          return mongoData.data;
        }
      }

      this.recordMiss(Date.now() - startTime);
      return null;
    } catch (error) {
      console.error('Cache get error:', error);
      this.recordMiss(Date.now() - startTime);
      return null;
    }
  }

  /**
   * Set data in cache (Redis and optionally MongoDB)
   */
  async set<T>(
    key: string,
    data: T,
    options: CacheOptions = {}
  ): Promise<boolean> {
    try {
      // Validate inputs
      if (!key || typeof key !== 'string') {
        throw new Error('Invalid cache key provided');
      }

      if (data === undefined) {
        throw new Error('Cannot cache undefined value');
      }

      const {
        ttl = CACHE_TTL.MEDIUM,
        priority = 'medium',
        tags = [],
        compress = false,
        fallbackToMongo = true
      } = options;

      // Validate TTL
      if (ttl <= 0) {
        throw new Error('TTL must be positive');
      }

      // Store in Redis
      await this.redis.setJson(key, data, ttl);

      // Store in MongoDB for persistence and fallback
      if (fallbackToMongo) {
        await this.setInMongo(key, data, {
          ttl,
          priority,
          tags,
          compress
        });
      }

      return true;
    } catch (error) {
      console.error('Cache set error:', error);
      return false;
    }
  }

  /**
   * Delete data from cache
   */
  async delete(key: string): Promise<boolean> {
    try {
      // Delete from Redis
      await this.redis.del(key);

      // Delete from MongoDB
      await Cache.deleteOne({ key });

      return true;
    } catch (error) {
      console.error('Cache delete error:', error);
      return false;
    }
  }

  /**
   * Check if key exists in cache
   */
  async exists(key: string): Promise<boolean> {
    try {
      const redisExists = await this.redis.exists(key);
      if (redisExists > 0) return true;

      const mongoExists = await Cache.exists({ key, isActive: true });
      return mongoExists > 0;
    } catch (error) {
      console.error('Cache exists error:', error);
      return false;
    }
  }

  /**
   * Get multiple keys at once
   */
  async getMultiple<T>(keys: string[]): Promise<Map<string, T | null>> {
    const results = new Map<string, T | null>();

    // Use pipeline for Redis efficiency
    try {
      const promises = keys.map(key => this.get<T>(key));
      const values = await Promise.all(promises);

      keys.forEach((key, index) => {
        results.set(key, values[index]);
      });
    } catch (error) {
      console.error('Cache getMultiple error:', error);
      keys.forEach(key => results.set(key, null));
    }

    return results;
  }

  /**
   * Set multiple keys at once
   */
  async setMultiple<T>(
    entries: Map<string, T>,
    options: CacheOptions = {}
  ): Promise<boolean> {
    try {
      const promises = Array.from(entries.entries()).map(([key, value]) =>
        this.set(key, value, options)
      );

      const results = await Promise.all(promises);
      return results.every(result => result);
    } catch (error) {
      console.error('Cache setMultiple error:', error);
      return false;
    }
  }

  /**
   * Invalidate cache by pattern
   */
  async invalidatePattern(pattern: string): Promise<number> {
    try {
      let deletedCount = 0;

      // For Redis, we need to scan for keys matching pattern
      // Note: This is a simplified implementation
      // In production, consider using Redis SCAN for large datasets
      try {
        const client = this.redis.getClient();
        const keys = await client.keys(pattern);
        if (keys.length > 0) {
          await client.del(keys);
          deletedCount += keys.length;
        }
      } catch (redisError) {
        console.warn('Redis pattern deletion failed:', redisError);
      }

      // Delete from MongoDB by pattern
      const mongoResult = await Cache.deleteMany({
        key: { $regex: pattern.replace(/\*/g, '.*') },
        isActive: true
      });

      deletedCount += mongoResult.deletedCount || 0;

      return deletedCount;
    } catch (error) {
      console.error('Cache invalidatePattern error:', error);
      return 0;
    }
  }

  /**
   * Invalidate cache by tags
   */
  async invalidateByTags(tags: string[]): Promise<number> {
    try {
      // Find entries with matching tags to get their Redis keys
      const entries = await Cache.find({
        tags: { $in: tags },
        isActive: true
      }).select('key');

      let deletedCount = 0;

      // Delete from Redis
      if (entries.length > 0) {
        try {
          const client = this.redis.getClient();
          const keys = entries.map(entry => entry.key);
          await client.del(keys);
          deletedCount += keys.length;
        } catch (redisError) {
          console.warn('Redis tag deletion failed:', redisError);
        }
      }

      // Delete from MongoDB
      const result = await Cache.deleteMany({
        tags: { $in: tags },
        isActive: true
      });

      deletedCount += result.deletedCount || 0;
      return deletedCount;
    } catch (error) {
      console.error('Cache invalidateByTags error:', error);
      return 0;
    }
  }

  /**
   * Warm cache with popular/important data
   */
  async warmCache(keys: string[], priority: 'high' | 'medium' | 'low' = 'medium'): Promise<void> {
    try {
      // Find entries that need warming
      const entries = await Cache.find({
        key: { $in: keys },
        isActive: true
      });

      for (const entry of entries) {
        if (entry.isExpired()) {
          // Schedule for background refresh
          await this.scheduleRefresh(entry.key, priority);
        } else {
          // Restore to Redis if not present
          const exists = await this.redis.exists(entry.key);
          if (!exists) {
            await this.restoreToRedis(entry.key, entry);
          }
        }
      }
    } catch (error) {
      console.error('Cache warming error:', error);
    }
  }

  /**
   * Get cache statistics
   */
  async getStats(): Promise<CacheStats> {
    try {
      let memoryUsage = 0;

      // Try to get Redis memory info
      try {
        const redisInfo = await this.redis.getClient().info('memory');
        const memoryMatch = redisInfo.match(/used_memory:(\d+)/);
        memoryUsage = memoryMatch ? parseInt(memoryMatch[1]) : 0;
      } catch (redisError) {
        console.warn('Could not get Redis memory info:', redisError);
      }

      const mongoStats = await Cache.getStats();
      const totalKeys = mongoStats[0]?.totalEntries || 0;

      return {
        hits: this.stats.hits,
        misses: this.stats.misses,
        hitRate: this.calculateHitRate(),
        totalKeys,
        memoryUsage,
        avgResponseTime: this.calculateAvgResponseTime()
      };
    } catch (error) {
      console.error('Cache stats error:', error);
      return {
        hits: this.stats.hits,
        misses: this.stats.misses,
        hitRate: this.calculateHitRate(),
        totalKeys: 0,
        memoryUsage: 0,
        avgResponseTime: this.calculateAvgResponseTime()
      };
    }
  }

  /**
   * Clean up expired entries
   */
  async cleanup(): Promise<{ deletedCount: number }> {
    try {
      const result = await Cache.cleanup({
        removeExpired: true,
        removeLowPriority: true,
        maxAge: 30 // Remove entries older than 30 days
      });

      return { deletedCount: result.deletedCount || 0 };
    } catch (error) {
      console.error('Cache cleanup error:', error);
      return { deletedCount: 0 };
    }
  }

  /**
   * Get cache health status
   */
  async getHealthStatus(): Promise<{
    redis: { status: string; details: any };
    mongodb: { status: string; details: any };
    overall: string;
  }> {
    try {
      // Check Redis health
      const redisHealth = await this.redis.healthCheck();

      // Check MongoDB health by attempting a simple query
      let mongoHealth;
      try {
        const count = await Cache.countDocuments({ isActive: true });
        mongoHealth = {
          status: 'healthy',
          details: { activeEntries: count }
        };
      } catch (mongoError) {
        mongoHealth = {
          status: 'unhealthy',
          details: { error: mongoError instanceof Error ? mongoError.message : 'Unknown error' }
        };
      }

      const overall = redisHealth.status === 'healthy' && mongoHealth.status === 'healthy'
        ? 'healthy'
        : 'degraded';

      return {
        redis: redisHealth,
        mongodb: mongoHealth,
        overall
      };
    } catch (error) {
      return {
        redis: { status: 'unknown', details: { error: 'Health check failed' } },
        mongodb: { status: 'unknown', details: { error: 'Health check failed' } },
        overall: 'unhealthy'
      };
    }
  }

  /**
   * Get cache entry from MongoDB
   */
  private async getFromMongo<T>(key: string): Promise<ICache | null> {
    try {
      const entry = await Cache.findByKey(key);
      if (!entry || entry.isExpired()) {
        return null;
      }

      // Update hit count
      await entry.hit();
      return entry;
    } catch (error) {
      console.error('MongoDB cache get error:', error);
      return null;
    }
  }

  /**
   * Set cache entry in MongoDB
   */
  private async setInMongo<T>(
    key: string,
    data: T,
    options: {
      ttl: number;
      priority: string;
      tags: string[];
      compress: boolean;
    }
  ): Promise<void> {
    try {
      const keyType = this.determineKeyType(key);
      const expiresAt = new Date(Date.now() + options.ttl * 1000);

      await Cache.findOneAndUpdate(
        { key },
        {
          key,
          keyType,
          data,
          isCompressed: options.compress,
          metadata: {
            source: 'api',
            fetchedAt: new Date(),
            expiresAt,
            hitCount: 0,
            size: Buffer.byteLength(JSON.stringify(data))
          },
          ttl: options.ttl,
          priority: options.priority,
          tags: options.tags,
          accessCount: 0,
          isActive: true
        },
        { upsert: true, new: true }
      );
    } catch (error) {
      console.error('MongoDB cache set error:', error);
    }
  }

  /**
   * Restore data from MongoDB to Redis
   */
  private async restoreToRedis(key: string, entry: ICache): Promise<void> {
    try {
      const remainingTTL = Math.max(
        Math.floor((entry.metadata.expiresAt.getTime() - Date.now()) / 1000),
        60 // Minimum 1 minute
      );

      await this.redis.setJson(key, entry.data, remainingTTL);
    } catch (error) {
      console.error('Redis restore error:', error);
    }
  }

  /**
   * Schedule cache refresh for background processing
   */
  private async scheduleRefresh(key: string, priority: string): Promise<void> {
    try {
      // Extract person information from cache key
      const keyParts = key.split(':');
      if (keyParts[0] === 'person' && keyParts.length >= 2) {
        const personId = keyParts[1];

        console.log(`Scheduled cache refresh for person: ${personId} with priority: ${priority}`);

        // TODO: Integrate with DataRefreshScheduler when available
        // For now, just log the scheduling request
      } else {
        console.log(`Scheduled cache refresh for key: ${key} with priority: ${priority}`);
      }
    } catch (error) {
      console.error(`Failed to schedule cache refresh for key ${key}:`, error);
      // Fall back to logging
      console.log(`Scheduled cache refresh for key: ${key} with priority: ${priority}`);
    }
  }

  /**
   * Determine cache key type from key pattern
   */
  private determineKeyType(key: string): string {
    const prefix = key.split(':')[0];
    switch (prefix) {
      case 'person': return 'person';
      case 'search': return 'search';
      case 'api': return 'api';
      case 'image': return 'image';
      case 'stats': return 'stats';
      default: return 'other';
    }
  }

  /**
   * Record cache hit
   */
  private recordHit(responseTime: number): void {
    this.stats.hits++;
    this.stats.totalRequests++;
    this.stats.responseTimeSum += responseTime;
  }

  /**
   * Record cache miss
   */
  private recordMiss(responseTime: number): void {
    this.stats.misses++;
    this.stats.totalRequests++;
    this.stats.responseTimeSum += responseTime;
  }

  /**
   * Calculate hit rate percentage
   */
  private calculateHitRate(): number {
    if (this.stats.totalRequests === 0) return 0;
    return (this.stats.hits / this.stats.totalRequests) * 100;
  }

  /**
   * Calculate average response time
   */
  private calculateAvgResponseTime(): number {
    if (this.stats.totalRequests === 0) return 0;
    return this.stats.responseTimeSum / this.stats.totalRequests;
  }
}

/**
 * Singleton instance of CacheManager
 * 
 * Features:
 * - Redis-first caching with MongoDB fallback
 * - Automatic cache warming and expiration
 * - Pattern-based and tag-based invalidation
 * - Performance monitoring and statistics
 * - Health checking for both Redis and MongoDB
 * - Configurable TTL and priority levels
 * 
 * Usage:
 * ```typescript
 * import { cacheManager } from './services/CacheManager';
 * 
 * // Store data
 * await cacheManager.set('user:123', userData, { ttl: 3600, tags: ['user'] });
 * 
 * // Retrieve data
 * const user = await cacheManager.get<UserData>('user:123');
 * 
 * // Invalidate by pattern
 * await cacheManager.invalidatePattern('user:*');
 * ```
 */
export const cacheManager = new CacheManager();