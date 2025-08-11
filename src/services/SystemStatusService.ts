/**
 * System Status Service
 * Provides comprehensive system health and status information
 */

import { cacheManager } from './CacheManager';
import { cacheWarmingService } from './CacheWarmingService';
import database from '../config/database';
import redis from '../config/redis';
import { PersonProfile } from '../models/PersonProfile';
import { SearchHistory } from '../models/SearchHistory';
import { User } from '../models/User';
import { Cache } from '../models/Cache';
import { CacheMonitoring } from '../models/CacheMonitoring';
import config from '../config';

export interface SystemHealth {
  status: 'healthy' | 'degraded' | 'critical';
  uptime: number;
  timestamp: string;
  version: string;
  environment: string;
}

export interface ServiceStatus {
  name: string;
  status: 'healthy' | 'degraded' | 'down';
  responseTime: number;
  details: any;
  lastChecked: string;
}

export interface DatabaseStats {
  collections: {
    users: number;
    profiles: number;
    searchHistory: number;
    cacheEntries: number;
    monitoringEntries: number;
  };
  totalDocuments: number;
  indexStats: any[];
}

export interface PerformanceMetrics {
  memory: {
    used: number;
    total: number;
    percentage: number;
    heap: {
      used: number;
      total: number;
    };
  };
  cpu: {
    usage: number;
    loadAverage: number[];
  };
  cache: {
    hitRate: number;
    totalKeys: number;
    memoryUsage: number;
  };
  requests: {
    total: number;
    avgResponseTime: number;
    errorRate: number;
  };
}

export interface SystemStatusResponse {
  health: SystemHealth;
  services: ServiceStatus[];
  database: DatabaseStats;
  performance: PerformanceMetrics;
  features: {
    cacheWarming: {
      enabled: boolean;
      inProgress: boolean;
      queueSize: number;
      lastRun: string;
    };
    backgroundJobs: {
      enabled: boolean;
      activeJobs: number;
    };
  };
}

export class SystemStatusService {
  private startTime = Date.now();
  private requestStats = {
    total: 0,
    totalResponseTime: 0,
    errors: 0
  };

  /**
   * Get comprehensive system status
   */
  async getSystemStatus(): Promise<SystemStatusResponse> {
    const startTime = Date.now();

    try {
      // Get all status components in parallel
      const [
        services,
        databaseStats,
        performanceMetrics,
        cacheStats
      ] = await Promise.all([
        this.getServiceStatuses(),
        this.getDatabaseStats(),
        this.getPerformanceMetrics(),
        cacheManager.getStats()
      ]);

      // Determine overall health
      const overallHealth = this.determineOverallHealth(services);

      // Get cache warming status
      const warmingStats = cacheWarmingService.getStats();

      const response: SystemStatusResponse = {
        health: {
          status: overallHealth,
          uptime: Date.now() - this.startTime,
          timestamp: new Date().toISOString(),
          version: process.env.npm_package_version || '1.0.0',
          environment: config.server.nodeEnv
        },
        services,
        database: databaseStats,
        performance: {
          ...performanceMetrics,
          cache: {
            hitRate: cacheStats.hitRate,
            totalKeys: cacheStats.totalKeys,
            memoryUsage: cacheStats.memoryUsage
          }
        },
        features: {
          cacheWarming: {
            enabled: true,
            inProgress: cacheWarmingService.isWarmingInProgress(),
            queueSize: cacheWarmingService.getQueueSize(),
            lastRun: warmingStats.lastRun.toISOString()
          },
          backgroundJobs: {
            enabled: true,
            activeJobs: 0 // TODO: Implement when background job system is ready
          }
        }
      };

      console.log(`System status check completed in ${Date.now() - startTime}ms`);
      return response;
    } catch (error) {
      console.error('Error getting system status:', error);
      throw error;
    }
  }

  /**
   * Get status of all services
   */
  private async getServiceStatuses(): Promise<ServiceStatus[]> {
    const services: ServiceStatus[] = [];

    // Database status
    const dbStartTime = Date.now();
    try {
      const dbHealth = await database.healthCheck();
      services.push({
        name: 'MongoDB',
        status: dbHealth.status as 'healthy' | 'degraded' | 'down',
        responseTime: Date.now() - dbStartTime,
        details: dbHealth.details,
        lastChecked: new Date().toISOString()
      });
    } catch (error) {
      services.push({
        name: 'MongoDB',
        status: 'down',
        responseTime: Date.now() - dbStartTime,
        details: { error: error instanceof Error ? error.message : 'Unknown error' },
        lastChecked: new Date().toISOString()
      });
    }

    // Redis status
    const redisStartTime = Date.now();
    try {
      const redisHealth = await redis.healthCheck();
      services.push({
        name: 'Redis',
        status: redisHealth.status as 'healthy' | 'degraded' | 'down',
        responseTime: Date.now() - redisStartTime,
        details: redisHealth.details,
        lastChecked: new Date().toISOString()
      });
    } catch (error) {
      services.push({
        name: 'Redis',
        status: 'down',
        responseTime: Date.now() - redisStartTime,
        details: { error: error instanceof Error ? error.message : 'Unknown error' },
        lastChecked: new Date().toISOString()
      });
    }

    // Cache Manager status
    const cacheStartTime = Date.now();
    try {
      const cacheHealth = await cacheManager.getHealthStatus();
      services.push({
        name: 'Cache Manager',
        status: cacheHealth.overall as 'healthy' | 'degraded' | 'down',
        responseTime: Date.now() - cacheStartTime,
        details: {
          redis: cacheHealth.redis,
          mongodb: cacheHealth.mongodb
        },
        lastChecked: new Date().toISOString()
      });
    } catch (error) {
      services.push({
        name: 'Cache Manager',
        status: 'down',
        responseTime: Date.now() - cacheStartTime,
        details: { error: error instanceof Error ? error.message : 'Unknown error' },
        lastChecked: new Date().toISOString()
      });
    }

    return services;
  }

  /**
   * Get database statistics
   */
  private async getDatabaseStats(): Promise<DatabaseStats> {
    try {
      const [
        userCount,
        profileCount,
        searchHistoryCount,
        cacheCount,
        monitoringCount
      ] = await Promise.all([
        User.countDocuments(),
        PersonProfile.countDocuments(),
        SearchHistory.countDocuments(),
        Cache.countDocuments(),
        CacheMonitoring.countDocuments()
      ]);

      const collections = {
        users: userCount,
        profiles: profileCount,
        searchHistory: searchHistoryCount,
        cacheEntries: cacheCount,
        monitoringEntries: monitoringCount
      };

      const totalDocuments = Object.values(collections).reduce((sum, count) => sum + count, 0);

      // Get index statistics (simplified)
      const indexStats: any[] = [];
      try {
        // This would require admin access to get detailed index stats
        // For now, return basic info
        indexStats.push({
          collection: 'users',
          indexes: ['_id_', 'email_1', 'createdAt_-1']
        });
        indexStats.push({
          collection: 'personprofiles',
          indexes: ['_id_', 'personId_1', 'slug_1', 'isActive_1_isPublic_1']
        });
      } catch (error) {
        console.warn('Could not fetch index statistics:', error);
      }

      return {
        collections,
        totalDocuments,
        indexStats
      };
    } catch (error) {
      console.error('Error getting database stats:', error);
      return {
        collections: {
          users: 0,
          profiles: 0,
          searchHistory: 0,
          cacheEntries: 0,
          monitoringEntries: 0
        },
        totalDocuments: 0,
        indexStats: []
      };
    }
  }

  /**
   * Get performance metrics
   */
  private async getPerformanceMetrics(): Promise<Omit<PerformanceMetrics, 'cache'>> {
    try {
      const memoryUsage = process.memoryUsage();
      const cpuUsage = process.cpuUsage();
      const loadAverage = require('os').loadavg();

      return {
        memory: {
          used: memoryUsage.rss,
          total: require('os').totalmem(),
          percentage: (memoryUsage.rss / require('os').totalmem()) * 100,
          heap: {
            used: memoryUsage.heapUsed,
            total: memoryUsage.heapTotal
          }
        },
        cpu: {
          usage: (cpuUsage.user + cpuUsage.system) / 1000000, // Convert to seconds
          loadAverage
        },
        requests: {
          total: this.requestStats.total,
          avgResponseTime: this.requestStats.total > 0 
            ? this.requestStats.totalResponseTime / this.requestStats.total 
            : 0,
          errorRate: this.requestStats.total > 0 
            ? (this.requestStats.errors / this.requestStats.total) * 100 
            : 0
        }
      };
    } catch (error) {
      console.error('Error getting performance metrics:', error);
      return {
        memory: {
          used: 0,
          total: 0,
          percentage: 0,
          heap: { used: 0, total: 0 }
        },
        cpu: {
          usage: 0,
          loadAverage: [0, 0, 0]
        },
        requests: {
          total: 0,
          avgResponseTime: 0,
          errorRate: 0
        }
      };
    }
  }

  /**
   * Determine overall system health based on service statuses
   */
  private determineOverallHealth(services: ServiceStatus[]): 'healthy' | 'degraded' | 'critical' {
    const downServices = services.filter(s => s.status === 'down');
    const degradedServices = services.filter(s => s.status === 'degraded');

    if (downServices.length > 0) {
      // Critical services down
      const criticalServices = ['MongoDB', 'Redis'];
      const criticalDown = downServices.some(s => criticalServices.includes(s.name));
      return criticalDown ? 'critical' : 'degraded';
    }

    if (degradedServices.length > 0) {
      return 'degraded';
    }

    return 'healthy';
  }

  /**
   * Record request statistics
   */
  recordRequest(responseTime: number, isError: boolean = false): void {
    this.requestStats.total++;
    this.requestStats.totalResponseTime += responseTime;
    if (isError) {
      this.requestStats.errors++;
    }
  }

  /**
   * Get uptime in seconds
   */
  getUptime(): number {
    return Math.floor((Date.now() - this.startTime) / 1000);
  }

  /**
   * Reset request statistics
   */
  resetStats(): void {
    this.requestStats = {
      total: 0,
      totalResponseTime: 0,
      errors: 0
    };
  }
}

// Singleton instance
export const systemStatusService = new SystemStatusService();