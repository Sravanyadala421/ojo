/**
 * Cache Management and Performance Routes
 * Handles cache warming, statistics, monitoring, and health checks
 */

import { Router, Request, Response } from 'express';
import { asyncHandler } from '../middleware';
import { cacheManager } from '../services/CacheManager';
import { cacheWarmingService } from '../services/CacheWarmingService';
import { systemStatusService } from '../services/SystemStatusService';
import { CacheMonitoring } from '../models/CacheMonitoring';
import { PersonProfile } from '../models/PersonProfile';
import { SearchHistory } from '../models/SearchHistory';
import { CacheKeys } from '../utils/cacheKeys';

const router = Router();

/**
 * @route GET /api/cache/stats
 * @desc Get comprehensive cache statistics
 * @access Public
 */
router.get('/stats', asyncHandler(async (req: Request, res: Response) => {
  try {
    // Get basic cache stats
    const cacheStats = await cacheManager.getStats();
    
    // Get warming service stats
    const warmingStats = cacheWarmingService.getStats();
    
    // Get latest monitoring data
    const latestMonitoring = await CacheMonitoring.getLatestStats('daily');
    
    // Get performance trend (last 7 days)
    const performanceTrend = await CacheMonitoring.getPerformanceTrend(7);
    
    // Get memory usage trend (last 7 days)
    const memoryTrend = await CacheMonitoring.getMemoryUsageTrend(7);
    
    res.json({
      success: true,
      data: {
        current: cacheStats,
        warming: warmingStats,
        monitoring: latestMonitoring,
        trends: {
          performance: performanceTrend,
          memory: memoryTrend
        },
        timestamp: new Date().toISOString()
      }
    });
  } catch (error) {
    console.error('Error fetching cache stats:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch cache statistics',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
}));

/**
 * @route GET /api/cache/health
 * @desc Get cache system health status
 * @access Public
 */
router.get('/health', asyncHandler(async (req: Request, res: Response) => {
  try {
    const healthStatus = await cacheManager.getHealthStatus();
    
    // Get recent health alerts
    const recentAlerts = await CacheMonitoring.getHealthAlerts('high', 10);
    
    // Determine overall status code
    const statusCode = healthStatus.overall === 'healthy' ? 200 : 
                      healthStatus.overall === 'degraded' ? 206 : 503;
    
    res.status(statusCode).json({
      success: true,
      data: {
        ...healthStatus,
        recentAlerts,
        timestamp: new Date().toISOString()
      }
    });
  } catch (error) {
    console.error('Error checking cache health:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to check cache health',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
}));

/**
 * @route POST /api/cache/warm
 * @desc Start cache warming process
 * @access Public
 */
router.post('/warm', asyncHandler(async (req: Request, res: Response) => {
  try {
    const { profiles, searches, priority = 'medium' } = req.body;
    
    // Validate priority
    if (!['low', 'medium', 'high'].includes(priority)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid priority. Must be low, medium, or high'
      });
    }
    
    // Check if warming is already in progress
    if (cacheWarmingService.isWarmingInProgress()) {
      return res.status(409).json({
        success: false,
        error: 'Cache warming is already in progress'
      });
    }
    
    // Schedule specific profiles if provided
    if (profiles && Array.isArray(profiles)) {
      for (const profileId of profiles) {
        cacheWarmingService.scheduleWarming({
          key: CacheKeys.personById(profileId),
          priority: priority as 'high' | 'medium' | 'low',
          type: 'person',
          identifier: profileId
        });
      }
    }
    
    // Schedule specific searches if provided
    if (searches && Array.isArray(searches)) {
      for (const searchQuery of searches) {
        cacheWarmingService.scheduleWarming({
          key: CacheKeys.search(searchQuery),
          priority: priority as 'high' | 'medium' | 'low',
          type: 'search',
          identifier: searchQuery
        });
      }
    }
    
    // Start the warming process
    cacheWarmingService.startWarming().catch(error => {
      console.error('Cache warming failed:', error);
    });
    
    res.json({
      success: true,
      message: 'Cache warming started',
      data: {
        queueSize: cacheWarmingService.getQueueSize(),
        priority,
        scheduledProfiles: profiles?.length || 0,
        scheduledSearches: searches?.length || 0,
        timestamp: new Date().toISOString()
      }
    });
  } catch (error) {
    console.error('Error starting cache warming:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to start cache warming',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
}));

/**
 * @route POST /api/cache/warm/popular
 * @desc Warm cache for popular profiles and trending searches
 * @access Public
 */
router.post('/warm/popular', asyncHandler(async (req: Request, res: Response) => {
  try {
    const { limit = 50, priority = 'medium' } = req.body;
    
    // Validate inputs
    if (limit < 1 || limit > 200) {
      return res.status(400).json({
        success: false,
        error: 'Limit must be between 1 and 200'
      });
    }
    
    if (!['low', 'medium', 'high'].includes(priority)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid priority. Must be low, medium, or high'
      });
    }
    
    // Check if warming is already in progress
    if (cacheWarmingService.isWarmingInProgress()) {
      return res.status(409).json({
        success: false,
        error: 'Cache warming is already in progress'
      });
    }
    
    // Get popular profiles
    const popularProfiles = await PersonProfile.find({
      isActive: true,
      isPublic: true
    })
    .sort({ popularityScore: -1, viewCount: -1 })
    .limit(Math.floor(limit * 0.7)) // 70% for profiles
    .select('personId slug');
    
    // Get trending searches
    const trendingSearches = await SearchHistory.getPopularSearches(7, Math.floor(limit * 0.3));
    
    // Schedule profile warming
    for (const profile of popularProfiles) {
      cacheWarmingService.scheduleWarming({
        key: CacheKeys.personById(profile.personId),
        priority: priority as 'high' | 'medium' | 'low',
        type: 'person',
        identifier: profile.personId
      });
      
      if (profile.slug) {
        cacheWarmingService.scheduleWarming({
          key: CacheKeys.personBySlug(profile.slug),
          priority: priority as 'high' | 'medium' | 'low',
          type: 'person',
          identifier: profile.slug
        });
      }
    }
    
    // Schedule search warming
    for (const search of trendingSearches) {
      cacheWarmingService.scheduleWarming({
        key: CacheKeys.search(search._id),
        priority: priority as 'high' | 'medium' | 'low',
        type: 'search',
        identifier: search._id
      });
    }
    
    // Start the warming process
    cacheWarmingService.startWarming().catch(error => {
      console.error('Popular cache warming failed:', error);
    });
    
    res.json({
      success: true,
      message: 'Popular cache warming started',
      data: {
        queueSize: cacheWarmingService.getQueueSize(),
        profilesScheduled: popularProfiles.length * 2, // personId + slug
        searchesScheduled: trendingSearches.length,
        priority,
        timestamp: new Date().toISOString()
      }
    });
  } catch (error) {
    console.error('Error starting popular cache warming:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to start popular cache warming',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
}));

/**
 * @route GET /api/cache/warm/status
 * @desc Get cache warming status and queue information
 * @access Public
 */
router.get('/warm/status', asyncHandler(async (req: Request, res: Response) => {
  try {
    const stats = cacheWarmingService.getStats();
    const isInProgress = cacheWarmingService.isWarmingInProgress();
    const queueSize = cacheWarmingService.getQueueSize();
    
    res.json({
      success: true,
      data: {
        isInProgress,
        queueSize,
        stats,
        timestamp: new Date().toISOString()
      }
    });
  } catch (error) {
    console.error('Error getting warming status:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get warming status',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
}));

/**
 * @route DELETE /api/cache/invalidate
 * @desc Invalidate cache entries by pattern or tags
 * @access Public
 */
router.delete('/invalidate', asyncHandler(async (req: Request, res: Response) => {
  try {
    const { pattern, tags, keys } = req.body;
    
    if (!pattern && !tags && !keys) {
      return res.status(400).json({
        success: false,
        error: 'Must provide pattern, tags, or keys for invalidation'
      });
    }
    
    let deletedCount = 0;
    const operations: string[] = [];
    
    // Invalidate by pattern
    if (pattern) {
      const patternDeleted = await cacheManager.invalidatePattern(pattern);
      deletedCount += patternDeleted;
      operations.push(`pattern: ${pattern} (${patternDeleted} keys)`);
    }
    
    // Invalidate by tags
    if (tags && Array.isArray(tags)) {
      const tagDeleted = await cacheManager.invalidateByTags(tags);
      deletedCount += tagDeleted;
      operations.push(`tags: ${tags.join(', ')} (${tagDeleted} keys)`);
    }
    
    // Invalidate specific keys
    if (keys && Array.isArray(keys)) {
      let keyDeleted = 0;
      for (const key of keys) {
        const deleted = await cacheManager.delete(key);
        if (deleted) keyDeleted++;
      }
      deletedCount += keyDeleted;
      operations.push(`keys: ${keys.length} specified (${keyDeleted} deleted)`);
    }
    
    res.json({
      success: true,
      message: 'Cache invalidation completed',
      data: {
        totalDeleted: deletedCount,
        operations,
        timestamp: new Date().toISOString()
      }
    });
  } catch (error) {
    console.error('Error invalidating cache:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to invalidate cache',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
}));

/**
 * @route POST /api/cache/refresh
 * @desc Refresh specific cache entries
 * @access Public
 */
router.post('/refresh', asyncHandler(async (req: Request, res: Response) => {
  try {
    const { keys, profileIds, searchQueries } = req.body;
    
    if (!keys && !profileIds && !searchQueries) {
      return res.status(400).json({
        success: false,
        error: 'Must provide keys, profileIds, or searchQueries for refresh'
      });
    }
    
    const refreshedKeys: string[] = [];
    const failedKeys: string[] = [];
    
    // Refresh specific keys
    if (keys && Array.isArray(keys)) {
      for (const key of keys) {
        try {
          // Delete the key to force refresh on next access
          await cacheManager.delete(key);
          refreshedKeys.push(key);
        } catch (error) {
          failedKeys.push(key);
        }
      }
    }
    
    // Refresh profile caches
    if (profileIds && Array.isArray(profileIds)) {
      for (const profileId of profileIds) {
        try {
          const profileKey = CacheKeys.personById(profileId);
          await cacheManager.delete(profileKey);
          refreshedKeys.push(profileKey);
          
          // Also refresh slug-based cache if exists
          const profile = await PersonProfile.findOne({ personId: profileId }).select('slug');
          if (profile?.slug) {
            const slugKey = CacheKeys.personBySlug(profile.slug);
            await cacheManager.delete(slugKey);
            refreshedKeys.push(slugKey);
          }
        } catch (error) {
          failedKeys.push(`profile:${profileId}`);
        }
      }
    }
    
    // Refresh search caches
    if (searchQueries && Array.isArray(searchQueries)) {
      for (const query of searchQueries) {
        try {
          const searchKey = CacheKeys.search(query);
          await cacheManager.delete(searchKey);
          refreshedKeys.push(searchKey);
        } catch (error) {
          failedKeys.push(`search:${query}`);
        }
      }
    }
    
    res.json({
      success: true,
      message: 'Cache refresh completed',
      data: {
        refreshedCount: refreshedKeys.length,
        failedCount: failedKeys.length,
        refreshedKeys: refreshedKeys.slice(0, 20), // Limit response size
        failedKeys,
        timestamp: new Date().toISOString()
      }
    });
  } catch (error) {
    console.error('Error refreshing cache:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to refresh cache',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
}));

/**
 * @route POST /api/cache/cleanup
 * @desc Clean up expired and low-priority cache entries
 * @access Public
 */
router.post('/cleanup', asyncHandler(async (req: Request, res: Response) => {
  try {
    const { force = false } = req.body;
    
    // Perform cache cleanup
    const cleanupResult = await cacheManager.cleanup();
    
    // Clean up monitoring data if force is true
    let monitoringCleanup = { deletedCount: 0 };
    if (force) {
      monitoringCleanup = await CacheMonitoring.cleanup(30); // Keep 30 days
    }
    
    res.json({
      success: true,
      message: 'Cache cleanup completed',
      data: {
        cacheEntriesDeleted: cleanupResult.deletedCount,
        monitoringEntriesDeleted: monitoringCleanup.deletedCount,
        force,
        timestamp: new Date().toISOString()
      }
    });
  } catch (error) {
    console.error('Error cleaning up cache:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to clean up cache',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
}));

/**
 * @route GET /api/cache/monitoring
 * @desc Get detailed cache monitoring data
 * @access Public
 */
router.get('/monitoring', asyncHandler(async (req: Request, res: Response) => {
  try {
    const { 
      period = 'daily', 
      days = 7, 
      includeAlerts = true,
      includeTopKeys = true 
    } = req.query;
    
    // Validate period
    if (!['hourly', 'daily', 'weekly', 'monthly'].includes(period as string)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid period. Must be hourly, daily, weekly, or monthly'
      });
    }
    
    // Get monitoring data for the specified period
    const monitoringData = await CacheMonitoring.getStatsForPeriod(
      period as string,
      new Date(Date.now() - Number(days) * 24 * 60 * 60 * 1000),
      new Date()
    );
    
    const response: any = {
      success: true,
      data: {
        period,
        days: Number(days),
        entries: monitoringData,
        timestamp: new Date().toISOString()
      }
    };
    
    // Include health alerts if requested
    if (includeAlerts === 'true') {
      const alerts = await CacheMonitoring.getHealthAlerts(undefined, 50);
      response.data.alerts = alerts;
    }
    
    // Include top performing keys if requested
    if (includeTopKeys === 'true') {
      const topKeys = await CacheMonitoring.getTopPerformingKeys(period as string, 20);
      response.data.topKeys = topKeys;
    }
    
    res.json(response);
  } catch (error) {
    console.error('Error fetching monitoring data:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch monitoring data',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
}));

/**
 * @route GET /api/cache/keys/:pattern
 * @desc Get cache keys matching a pattern
 * @access Public
 */
router.get('/keys/:pattern', asyncHandler(async (req: Request, res: Response) => {
  try {
    const { pattern } = req.params;
    const { limit = 100 } = req.query;
    
    if (!pattern) {
      return res.status(400).json({
        success: false,
        error: 'Pattern parameter is required'
      });
    }
    
    // For security, limit the patterns that can be searched
    const allowedPatterns = [
      'person:*',
      'search:*',
      'api:*',
      'stats:*',
      'image:*'
    ];
    
    const isAllowed = allowedPatterns.some(allowed => 
      pattern.startsWith(allowed.replace('*', ''))
    );
    
    if (!isAllowed) {
      return res.status(403).json({
        success: false,
        error: 'Pattern not allowed. Use person:*, search:*, api:*, stats:*, or image:*'
      });
    }
    
    // This is a simplified implementation
    // In production, you'd want to use Redis SCAN for better performance
    const keys: string[] = [];
    
    // Note: This would need to be implemented based on your Redis client
    // For now, return a placeholder response
    res.json({
      success: true,
      data: {
        pattern,
        keys,
        count: keys.length,
        limit: Number(limit),
        timestamp: new Date().toISOString()
      }
    });
  } catch (error) {
    console.error('Error fetching cache keys:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch cache keys',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
}));

/**
 * @route GET /api/cache/system/status
 * @desc Get comprehensive system status including cache, database, and performance metrics
 * @access Public
 */
router.get('/system/status', asyncHandler(async (req: Request, res: Response) => {
  try {
    const systemStatus = await systemStatusService.getSystemStatus();
    
    // Determine HTTP status code based on system health
    const statusCode = systemStatus.health.status === 'healthy' ? 200 :
                      systemStatus.health.status === 'degraded' ? 206 : 503;
    
    res.status(statusCode).json({
      success: true,
      data: systemStatus
    });
  } catch (error) {
    console.error('Error getting system status:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get system status',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
}));

export default router;