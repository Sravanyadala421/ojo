import { CacheManager, cacheManager } from '../services/CacheManager';
import { Cache } from '../models/Cache';
import RedisConnection from '../config/redis';

// Mock dependencies
jest.mock('../config/redis');
jest.mock('../models/Cache');

describe('CacheManager', () => {
  let mockRedis: jest.Mocked<typeof RedisConnection>;
  let mockCache: jest.Mocked<typeof Cache>;

  beforeEach(() => {
    mockRedis = RedisConnection as jest.Mocked<typeof RedisConnection>;
    mockCache = Cache as jest.Mocked<typeof Cache>;
    
    // Reset mocks
    jest.clearAllMocks();
    
    // Setup default mock implementations
    mockRedis.getJson = jest.fn().mockResolvedValue(null);
    mockRedis.setJson = jest.fn().mockResolvedValue(undefined);
    mockRedis.del = jest.fn().mockResolvedValue(1);
    mockRedis.exists = jest.fn().mockResolvedValue(0);
    mockRedis.getClient = jest.fn().mockReturnValue({
      info: jest.fn().mockResolvedValue('used_memory:1024'),
      keys: jest.fn().mockResolvedValue([]),
      del: jest.fn().mockResolvedValue(0)
    });
  });

  describe('get', () => {
    it('should return data from Redis cache', async () => {
      const testData = { name: 'John Doe', age: 30 };
      mockRedis.getJson.mockResolvedValue(testData);

      const result = await cacheManager.get('test:key');

      expect(result).toEqual(testData);
      expect(mockRedis.getJson).toHaveBeenCalledWith('test:key');
    });

    it('should return null when key not found', async () => {
      mockRedis.getJson.mockResolvedValue(null);

      const result = await cacheManager.get('nonexistent:key');

      expect(result).toBeNull();
    });

    it('should fallback to MongoDB when Redis fails', async () => {
      const testData = { name: 'Jane Doe', age: 25 };
      const mockCacheEntry = {
        data: testData,
        isExpired: jest.fn().mockReturnValue(false),
        hit: jest.fn().mockResolvedValue(undefined)
      };

      mockRedis.getJson.mockResolvedValue(null);
      mockCache.findByKey = jest.fn().mockResolvedValue(mockCacheEntry);

      const result = await cacheManager.get('test:key', { fallbackToMongo: true });

      expect(result).toEqual(testData);
      expect(mockCache.findByKey).toHaveBeenCalledWith('test:key');
    });
  });

  describe('set', () => {
    it('should store data in both Redis and MongoDB', async () => {
      const testData = { name: 'John Doe', age: 30 };
      mockCache.findOneAndUpdate = jest.fn().mockResolvedValue({});

      const result = await cacheManager.set('test:key', testData);

      expect(result).toBe(true);
      expect(mockRedis.setJson).toHaveBeenCalledWith('test:key', testData, 3600);
      expect(mockCache.findOneAndUpdate).toHaveBeenCalled();
    });

    it('should handle custom TTL and options', async () => {
      const testData = { name: 'John Doe', age: 30 };
      const options = {
        ttl: 7200,
        priority: 'high' as const,
        tags: ['person', 'profile']
      };

      mockCache.findOneAndUpdate = jest.fn().mockResolvedValue({});

      const result = await cacheManager.set('test:key', testData, options);

      expect(result).toBe(true);
      expect(mockRedis.setJson).toHaveBeenCalledWith('test:key', testData, 7200);
    });
  });

  describe('delete', () => {
    it('should delete from both Redis and MongoDB', async () => {
      mockCache.deleteOne = jest.fn().mockResolvedValue({ deletedCount: 1 });

      const result = await cacheManager.delete('test:key');

      expect(result).toBe(true);
      expect(mockRedis.del).toHaveBeenCalledWith('test:key');
      expect(mockCache.deleteOne).toHaveBeenCalledWith({ key: 'test:key' });
    });
  });

  describe('exists', () => {
    it('should return true when key exists in Redis', async () => {
      mockRedis.exists.mockResolvedValue(1);

      const result = await cacheManager.exists('test:key');

      expect(result).toBe(true);
      expect(mockRedis.exists).toHaveBeenCalledWith('test:key');
    });

    it('should check MongoDB when key not in Redis', async () => {
      mockRedis.exists.mockResolvedValue(0);
      mockCache.exists = jest.fn().mockResolvedValue(1);

      const result = await cacheManager.exists('test:key');

      expect(result).toBe(true);
      expect(mockCache.exists).toHaveBeenCalledWith({ key: 'test:key', isActive: true });
    });
  });

  describe('getMultiple', () => {
    it('should get multiple keys at once', async () => {
      const keys = ['key1', 'key2', 'key3'];
      const values = [{ data: 'value1' }, { data: 'value2' }, null];

      mockRedis.getJson
        .mockResolvedValueOnce(values[0])
        .mockResolvedValueOnce(values[1])
        .mockResolvedValueOnce(values[2]);

      const result = await cacheManager.getMultiple(keys);

      expect(result.size).toBe(3);
      expect(result.get('key1')).toEqual(values[0]);
      expect(result.get('key2')).toEqual(values[1]);
      expect(result.get('key3')).toBeNull();
    });
  });

  describe('invalidatePattern', () => {
    it('should delete keys matching pattern', async () => {
      const mockClient = {
        keys: jest.fn().mockResolvedValue(['test:key1', 'test:key2']),
        del: jest.fn().mockResolvedValue(2)
      };
      mockRedis.getClient.mockReturnValue(mockClient as any);
      mockCache.deleteMany = jest.fn().mockResolvedValue({ deletedCount: 2 });

      const result = await cacheManager.invalidatePattern('test:*');

      expect(result).toBe(4); // 2 from Redis + 2 from MongoDB
      expect(mockClient.keys).toHaveBeenCalledWith('test:*');
      expect(mockClient.del).toHaveBeenCalledWith(['test:key1', 'test:key2']);
    });
  });

  describe('getStats', () => {
    it('should return cache statistics', async () => {
      const mockClient = {
        info: jest.fn().mockResolvedValue('used_memory:2048')
      };
      mockRedis.getClient.mockReturnValue(mockClient as any);
      mockCache.getStats = jest.fn().mockResolvedValue([{ totalEntries: 100 }]);

      const stats = await cacheManager.getStats();

      expect(stats).toEqual({
        hits: 0,
        misses: 0,
        hitRate: 0,
        totalKeys: 100,
        memoryUsage: 2048,
        avgResponseTime: 0
      });
    });
  });

  describe('cleanup', () => {
    it('should clean up expired entries', async () => {
      mockCache.cleanup = jest.fn().mockResolvedValue({ deletedCount: 10 });

      const result = await cacheManager.cleanup();

      expect(result.deletedCount).toBe(10);
      expect(mockCache.cleanup).toHaveBeenCalledWith({
        removeExpired: true,
        removeLowPriority: true,
        maxAge: 30
      });
    });
  });
});