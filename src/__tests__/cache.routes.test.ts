/**
 * Cache Routes Tests
 * Tests for cache management and performance endpoints
 */

import request from 'supertest';
import express from 'express';
import cacheRoutes from '../routes/cache';
import { cacheManager } from '../services/CacheManager';
import { cacheWarmingService } from '../services/CacheWarmingService';
import { systemStatusService } from '../services/SystemStatusService';
import { CacheMonitoring } from '../models/CacheMonitoring';
import { PersonProfile } from '../models/PersonProfile';
import { SearchHistory } from '../models/SearchHistory';

// Mock dependencies
jest.mock('../services/CacheManager');
jest.mock('../services/CacheWarmingService');
jest.mock('../services/SystemStatusService');
jest.mock('../models/CacheMonitoring');
jest.mock('../models/PersonProfile');
jest.mock('../models/SearchHistory');

const app = express();
app.use(express.json());
app.use('/api/cache', cacheRoutes);

describe('Cache Routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('GET /api/cache/stats', () => {
    it('should return comprehensive cache statistics', async () => {
      const mockCacheStats = {
        hits: 1000,
        misses: 200,
        hitRate: 83.33,
        totalKeys: 500,
        memoryUsage: 1024000,
        avgResponseTime: 15
      };

      const mockWarmingStats = {
        totalJobs: 50,
        completedJobs: 45,
        failedJobs: 2,
        avgDuration: 2500,
        lastRun: new Date()
      };

      const mockMonitoring = {
        period: 'daily',
        performance: mockCacheStats,
        memoryUsage: { redisMemoryUsed: 1024000 }
      };

      (cacheManager.getStats as jest.Mock).mockResolvedValue(mockCacheStats);
      (cacheWarmingService.getStats as jest.Mock).mockReturnValue(mockWarmingStats);
      (CacheMonitoring.getLatestStats as jest.Mock).mockResolvedValue(mockMonitoring);
      (CacheMonitoring.getPerformanceTrend as jest.Mock).mockResolvedValue([]);
      (CacheMonitoring.getMemoryUsageTrend as jest.Mock).mockResolvedValue([]);

      const response = await request(app)
        .get('/api/cache/stats')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.current).toEqual(mockCacheStats);
      expect(response.body.data.warming).toEqual(mockWarmingStats);
      expect(response.body.data.monitoring).toEqual(mockMonitoring);
      expect(response.body.data.trends).toBeDefined();
    });

    it('should handle errors gracefully', async () => {
      (cacheManager.getStats as jest.Mock).mockRejectedValue(new Error('Cache error'));

      const response = await request(app)
        .get('/api/cache/stats')
        .expect(500);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Failed to fetch cache statistics');
    });
  });

  describe('GET /api/cache/health', () => {
    it('should return healthy status when all systems are operational', async () => {
      const mockHealthStatus = {
        redis: { status: 'healthy', details: {} },
        mongodb: { status: 'healthy', details: {} },
        overall: 'healthy'
      };

      (cacheManager.getHealthStatus as jest.Mock).mockResolvedValue(mockHealthStatus);
      (CacheMonitoring.getHealthAlerts as jest.Mock).mockResolvedValue([]);

      const response = await request(app)
        .get('/api/cache/health')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.overall).toBe('healthy');
    });

    it('should return degraded status with 206 code', async () => {
      const mockHealthStatus = {
        redis: { status: 'healthy', details: {} },
        mongodb: { status: 'degraded', details: {} },
        overall: 'degraded'
      };

      (cacheManager.getHealthStatus as jest.Mock).mockResolvedValue(mockHealthStatus);
      (CacheMonitoring.getHealthAlerts as jest.Mock).mockResolvedValue([]);

      const response = await request(app)
        .get('/api/cache/health')
        .expect(206);

      expect(response.body.success).toBe(true);
      expect(response.body.data.overall).toBe('degraded');
    });

    it('should return critical status with 503 code', async () => {
      const mockHealthStatus = {
        redis: { status: 'down', details: {} },
        mongodb: { status: 'down', details: {} },
        overall: 'critical'
      };

      (cacheManager.getHealthStatus as jest.Mock).mockResolvedValue(mockHealthStatus);
      (CacheMonitoring.getHealthAlerts as jest.Mock).mockResolvedValue([]);

      const response = await request(app)
        .get('/api/cache/health')
        .expect(503);

      expect(response.body.success).toBe(true);
      expect(response.body.data.overall).toBe('critical');
    });
  });

  describe('POST /api/cache/warm', () => {
    it('should start cache warming with specific profiles and searches', async () => {
      (cacheWarmingService.isWarmingInProgress as jest.Mock).mockReturnValue(false);
      (cacheWarmingService.getQueueSize as jest.Mock).mockReturnValue(10);
      (cacheWarmingService.scheduleWarming as jest.Mock).mockImplementation(() => {});
      (cacheWarmingService.startWarming as jest.Mock).mockResolvedValue(undefined);

      const response = await request(app)
        .post('/api/cache/warm')
        .send({
          profiles: ['profile1', 'profile2'],
          searches: ['search1', 'search2'],
          priority: 'high'
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Cache warming started');
      expect(response.body.data.scheduledProfiles).toBe(2);
      expect(response.body.data.scheduledSearches).toBe(2);
      expect(response.body.data.priority).toBe('high');
    });

    it('should reject invalid priority', async () => {
      const response = await request(app)
        .post('/api/cache/warm')
        .send({
          profiles: ['profile1'],
          priority: 'invalid'
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toContain('Invalid priority');
    });

    it('should reject when warming is already in progress', async () => {
      (cacheWarmingService.isWarmingInProgress as jest.Mock).mockReturnValue(true);

      const response = await request(app)
        .post('/api/cache/warm')
        .send({
          profiles: ['profile1']
        })
        .expect(409);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Cache warming is already in progress');
    });
  });

  describe('POST /api/cache/warm/popular', () => {
    it('should warm popular profiles and trending searches', async () => {
      const mockProfiles = [
        { personId: 'person1', slug: 'person-1' },
        { personId: 'person2', slug: 'person-2' }
      ];

      const mockSearches = [
        { _id: 'search1', count: 100 },
        { _id: 'search2', count: 80 }
      ];

      (cacheWarmingService.isWarmingInProgress as jest.Mock).mockReturnValue(false);
      (cacheWarmingService.getQueueSize as jest.Mock).mockReturnValue(8);
      (PersonProfile.find as jest.Mock).mockReturnValue({
        sort: jest.fn().mockReturnThis(),
        limit: jest.fn().mockReturnThis(),
        select: jest.fn().mockResolvedValue(mockProfiles)
      });
      (SearchHistory.getPopularSearches as jest.Mock).mockResolvedValue(mockSearches);
      (cacheWarmingService.scheduleWarming as jest.Mock).mockImplementation(() => {});
      (cacheWarmingService.startWarming as jest.Mock).mockResolvedValue(undefined);

      const response = await request(app)
        .post('/api/cache/warm/popular')
        .send({
          limit: 50,
          priority: 'medium'
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Popular cache warming started');
      expect(response.body.data.profilesScheduled).toBe(4); // 2 profiles * 2 (personId + slug)
      expect(response.body.data.searchesScheduled).toBe(2);
    });

    it('should validate limit parameter', async () => {
      const response = await request(app)
        .post('/api/cache/warm/popular')
        .send({
          limit: 300 // Too high
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toContain('Limit must be between 1 and 200');
    });
  });

  describe('GET /api/cache/warm/status', () => {
    it('should return warming status and queue information', async () => {
      const mockStats = {
        totalJobs: 100,
        completedJobs: 90,
        failedJobs: 5,
        avgDuration: 2000,
        lastRun: new Date()
      };

      (cacheWarmingService.getStats as jest.Mock).mockReturnValue(mockStats);
      (cacheWarmingService.isWarmingInProgress as jest.Mock).mockReturnValue(true);
      (cacheWarmingService.getQueueSize as jest.Mock).mockReturnValue(15);

      const response = await request(app)
        .get('/api/cache/warm/status')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.isInProgress).toBe(true);
      expect(response.body.data.queueSize).toBe(15);
      expect(response.body.data.stats).toEqual(mockStats);
    });
  });

  describe('DELETE /api/cache/invalidate', () => {
    it('should invalidate cache by pattern', async () => {
      (cacheManager.invalidatePattern as jest.Mock).mockResolvedValue(25);

      const response = await request(app)
        .delete('/api/cache/invalidate')
        .send({
          pattern: 'person:*'
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.totalDeleted).toBe(25);
      expect(response.body.data.operations).toContain('pattern: person:* (25 keys)');
    });

    it('should invalidate cache by tags', async () => {
      (cacheManager.invalidateByTags as jest.Mock).mockResolvedValue(15);

      const response = await request(app)
        .delete('/api/cache/invalidate')
        .send({
          tags: ['user', 'profile']
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.totalDeleted).toBe(15);
    });

    it('should invalidate specific keys', async () => {
      (cacheManager.delete as jest.Mock)
        .mockResolvedValueOnce(true)
        .mockResolvedValueOnce(true)
        .mockResolvedValueOnce(false);

      const response = await request(app)
        .delete('/api/cache/invalidate')
        .send({
          keys: ['key1', 'key2', 'key3']
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.totalDeleted).toBe(2); // Only 2 successful deletions
    });

    it('should require at least one invalidation method', async () => {
      const response = await request(app)
        .delete('/api/cache/invalidate')
        .send({})
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toContain('Must provide pattern, tags, or keys');
    });
  });

  describe('POST /api/cache/refresh', () => {
    it('should refresh specific cache keys', async () => {
      (cacheManager.delete as jest.Mock).mockResolvedValue(true);

      const response = await request(app)
        .post('/api/cache/refresh')
        .send({
          keys: ['key1', 'key2']
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.refreshedCount).toBe(2);
      expect(response.body.data.failedCount).toBe(0);
    });

    it('should refresh profile caches', async () => {
      (cacheManager.delete as jest.Mock).mockResolvedValue(true);
      (PersonProfile.findOne as jest.Mock).mockResolvedValue({ slug: 'test-profile' });

      const response = await request(app)
        .post('/api/cache/refresh')
        .send({
          profileIds: ['profile1']
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.refreshedCount).toBe(2); // personId + slug
    });

    it('should require at least one refresh method', async () => {
      const response = await request(app)
        .post('/api/cache/refresh')
        .send({})
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toContain('Must provide keys, profileIds, or searchQueries');
    });
  });

  describe('POST /api/cache/cleanup', () => {
    it('should clean up expired cache entries', async () => {
      (cacheManager.cleanup as jest.Mock).mockResolvedValue({ deletedCount: 50 });

      const response = await request(app)
        .post('/api/cache/cleanup')
        .send({})
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.cacheEntriesDeleted).toBe(50);
      expect(response.body.data.monitoringEntriesDeleted).toBe(0);
    });

    it('should force cleanup including monitoring data', async () => {
      (cacheManager.cleanup as jest.Mock).mockResolvedValue({ deletedCount: 50 });
      (CacheMonitoring.cleanup as jest.Mock).mockResolvedValue({ deletedCount: 25 });

      const response = await request(app)
        .post('/api/cache/cleanup')
        .send({
          force: true
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.cacheEntriesDeleted).toBe(50);
      expect(response.body.data.monitoringEntriesDeleted).toBe(25);
      expect(response.body.data.force).toBe(true);
    });
  });

  describe('GET /api/cache/monitoring', () => {
    it('should return monitoring data for specified period', async () => {
      const mockMonitoringData = [
        { period: 'daily', periodStart: new Date(), performance: { hitRate: 85 } }
      ];

      (CacheMonitoring.getStatsForPeriod as jest.Mock).mockResolvedValue(mockMonitoringData);
      (CacheMonitoring.getHealthAlerts as jest.Mock).mockResolvedValue([]);
      (CacheMonitoring.getTopPerformingKeys as jest.Mock).mockResolvedValue([]);

      const response = await request(app)
        .get('/api/cache/monitoring')
        .query({
          period: 'daily',
          days: 7,
          includeAlerts: 'true',
          includeTopKeys: 'true'
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.period).toBe('daily');
      expect(response.body.data.days).toBe(7);
      expect(response.body.data.entries).toEqual(mockMonitoringData);
      expect(response.body.data.alerts).toBeDefined();
      expect(response.body.data.topKeys).toBeDefined();
    });

    it('should validate period parameter', async () => {
      const response = await request(app)
        .get('/api/cache/monitoring')
        .query({
          period: 'invalid'
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toContain('Invalid period');
    });
  });

  describe('GET /api/cache/keys/:pattern', () => {
    it('should return cache keys for allowed patterns', async () => {
      const response = await request(app)
        .get('/api/cache/keys/person:test')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.pattern).toBe('person:test');
      expect(response.body.data.keys).toBeDefined();
    });

    it('should reject disallowed patterns', async () => {
      const response = await request(app)
        .get('/api/cache/keys/admin:sensitive')
        .expect(403);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toContain('Pattern not allowed');
    });
  });

  describe('GET /api/cache/system/status', () => {
    it('should return comprehensive system status', async () => {
      const mockSystemStatus = {
        health: {
          status: 'healthy',
          uptime: 3600000,
          timestamp: new Date().toISOString(),
          version: '1.0.0',
          environment: 'test'
        },
        services: [
          { name: 'MongoDB', status: 'healthy', responseTime: 10 },
          { name: 'Redis', status: 'healthy', responseTime: 5 }
        ],
        database: {
          collections: { users: 100, profiles: 500 },
          totalDocuments: 600
        },
        performance: {
          memory: { used: 1024000, total: 8192000, percentage: 12.5 },
          cpu: { usage: 15.5, loadAverage: [0.5, 0.3, 0.2] },
          cache: { hitRate: 85, totalKeys: 1000, memoryUsage: 512000 }
        },
        features: {
          cacheWarming: { enabled: true, inProgress: false, queueSize: 0 },
          backgroundJobs: { enabled: true, activeJobs: 0 }
        }
      };

      (systemStatusService.getSystemStatus as jest.Mock).mockResolvedValue(mockSystemStatus);

      const response = await request(app)
        .get('/api/cache/system/status')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockSystemStatus);
    });

    it('should return degraded status with 206 code', async () => {
      const mockSystemStatus = {
        health: { status: 'degraded' },
        services: [],
        database: {},
        performance: {},
        features: {}
      };

      (systemStatusService.getSystemStatus as jest.Mock).mockResolvedValue(mockSystemStatus);

      const response = await request(app)
        .get('/api/cache/system/status')
        .expect(206);

      expect(response.body.success).toBe(true);
      expect(response.body.data.health.status).toBe('degraded');
    });

    it('should return critical status with 503 code', async () => {
      const mockSystemStatus = {
        health: { status: 'critical' },
        services: [],
        database: {},
        performance: {},
        features: {}
      };

      (systemStatusService.getSystemStatus as jest.Mock).mockResolvedValue(mockSystemStatus);

      const response = await request(app)
        .get('/api/cache/system/status')
        .expect(503);

      expect(response.body.success).toBe(true);
      expect(response.body.data.health.status).toBe('critical');
    });
  });
});