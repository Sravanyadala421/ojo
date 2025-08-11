import { SearchAnalytics, ISearchAnalytics } from '../models/SearchAnalytics';
import { TrendingSearch, ITrendingSearch } from '../models/TrendingSearch';
import { CacheManager } from './CacheManager';
import logger from '../utils/logger';
import { v4 as uuidv4 } from 'uuid';

export interface SearchTrackingData {
  searchId?: string;
  sessionId?: string;
  userId?: string;
  query: string;
  searchType?: 'name' | 'occupation' | 'keyword' | 'advanced';
  performance: {
    responseTime: number;
    cacheHitRate: number;
    apiCallsUsed: number;
    resultsReturned: number;
    errorOccurred?: boolean;
    errorType?: string;
  };
  context?: {
    userAgent?: string;
    ipAddress?: string;
    referrer?: string;
    deviceType?: 'desktop' | 'mobile' | 'tablet' | 'unknown';
    country?: string;
    region?: string;
    city?: string;
  };
  isBot?: boolean;
}

export interface ClickTrackingData {
  searchId: string;
  personId: string;
  personName: string;
  rank: number;
  timeToClick: number;
}

export interface TrendingSearchResult {
  query: string;
  searchCount: number;
  uniqueUserCount: number;
  avgResponseTime: number;
  avgClickThroughRate: number;
  totalClicks: number;
  trendScore: number;
  lastSearched: Date;
  growthRate?: number;
}

export interface SearchPerformanceMetrics {
  totalSearches: number;
  avgResponseTime: number;
  avgCacheHitRate: number;
  avgClickThroughRate: number;
  errorRate: number;
  uniqueUserCount: number;
  totalClicks: number;
  date?: any;
}

export class SearchAnalyticsService {
  private cacheManager: CacheManager;
  private readonly TRENDING_CACHE_TTL = 3600; // 1 hour
  private readonly PERFORMANCE_CACHE_TTL = 1800; // 30 minutes

  constructor() {
    this.cacheManager = new CacheManager();
  }

  /**
   * Track a search event with performance metrics
   * Requirements: 9.3, 9.4
   */
  async trackSearch(data: SearchTrackingData): Promise<string> {
    try {
      const searchId = data.searchId || uuidv4();
      
      // Detect if request is from a bot
      const isBot = data.isBot || this.detectBot(data.context?.userAgent);
      
      // Create analytics record
      const analyticsData: Partial<ISearchAnalytics> = {
        searchId,
        sessionId: data.sessionId,
        userId: data.userId ? data.userId as any : undefined,
        query: data.query,
        searchType: data.searchType || 'name',
        performance: {
          responseTime: data.performance.responseTime,
          cacheHitRate: data.performance.cacheHitRate,
          apiCallsUsed: data.performance.apiCallsUsed,
          resultsReturned: data.performance.resultsReturned,
          errorOccurred: data.performance.errorOccurred || false,
          errorType: data.performance.errorType
        },
        userAgent: data.context?.userAgent,
        ipAddress: this.hashIP(data.context?.ipAddress),
        referrer: data.context?.referrer,
        deviceType: data.context?.deviceType || this.detectDeviceType(data.context?.userAgent),
        country: data.context?.country,
        region: data.context?.region,
        city: data.context?.city,
        searchedAt: new Date(),
        isBot,
        isValid: !isBot && data.query.trim().length > 0
      };

      const analytics = await SearchAnalytics.create(analyticsData);
      
      logger.info(`Search tracked: ${searchId} - Query: "${data.query}" - Results: ${data.performance.resultsReturned}`);
      
      // Invalidate trending cache asynchronously
      this.invalidateTrendingCache().catch(error => 
        logger.error('Error invalidating trending cache:', error)
      );
      
      return searchId;
    } catch (error) {
      logger.error('Error tracking search:', error);
      throw error;
    }
  }

  /**
   * Track a click-through event
   * Requirements: 9.4
   */
  async trackClick(data: ClickTrackingData): Promise<void> {
    try {
      const analytics = await SearchAnalytics.findOne({ searchId: data.searchId });
      
      if (!analytics) {
        logger.warn(`Analytics record not found for search ID: ${data.searchId}`);
        return;
      }

      await analytics.addClick(
        data.personId,
        data.personName,
        data.rank,
        data.timeToClick
      );

      logger.info(`Click tracked: ${data.searchId} - Person: ${data.personName} - Rank: ${data.rank}`);
    } catch (error) {
      logger.error('Error tracking click:', error);
      throw error;
    }
  }

  /**
   * Update time spent viewing search results
   * Requirements: 9.4
   */
  async updateTimeSpent(searchId: string, additionalSeconds: number): Promise<void> {
    try {
      const analytics = await SearchAnalytics.findOne({ searchId });
      
      if (!analytics) {
        logger.warn(`Analytics record not found for search ID: ${searchId}`);
        return;
      }

      await analytics.updateTimeSpent(additionalSeconds);
      
      logger.debug(`Time spent updated: ${searchId} - Additional: ${additionalSeconds}s`);
    } catch (error) {
      logger.error('Error updating time spent:', error);
      throw error;
    }
  }

  /**
   * Get trending searches with caching
   * Requirements: 9.3
   */
  async getTrendingSearches(
    period: 'hourly' | 'daily' | 'weekly' = 'daily',
    limit: number = 10
  ): Promise<TrendingSearchResult[]> {
    try {
      const cacheKey = `trending:${period}:${limit}`;
      
      // Check cache first
      const cached = await this.cacheManager.get<TrendingSearchResult[]>(cacheKey);
      if (cached) {
        logger.debug(`Trending cache hit for period: ${period}`);
        return cached;
      }

      // Get from database
      const trending = await TrendingSearch.getCurrentTrending(period, limit);
      
      // Cache results
      await this.cacheManager.set(cacheKey, trending, { 
        ttl: this.TRENDING_CACHE_TTL,
        tags: ['trending', `trending:${period}`]
      });

      logger.info(`Trending searches retrieved for period: ${period} - Count: ${trending.length}`);
      
      return trending;
    } catch (error) {
      logger.error('Error getting trending searches:', error);
      throw error;
    }
  }

  /**
   * Calculate and cache trending searches for a specific period
   * Requirements: 9.3
   */
  async calculateTrendingSearches(
    period: 'hourly' | 'daily' | 'weekly' = 'daily'
  ): Promise<void> {
    try {
      const { periodStart, periodEnd } = this.getPeriodBounds(period);
      
      logger.info(`Calculating trending searches for ${period} period: ${periodStart.toISOString()} to ${periodEnd.toISOString()}`);

      // Get trending data from analytics
      const trendingData = await SearchAnalytics.getTrendingSearches(
        this.getDaysForPeriod(period),
        50, // Get top 50 for storage
        true // Exclude bots
      );

      // Calculate growth rates by comparing with previous period
      const trendingWithGrowth = await this.calculateGrowthRates(trendingData, period);

      // Get additional metadata
      const metadata = await this.getTrendingMetadata(periodStart, periodEnd);

      // Store in trending collection
      await TrendingSearch.createOrUpdateTrending(
        period,
        periodStart,
        periodEnd,
        trendingWithGrowth,
        metadata
      );

      // Invalidate cache
      await this.invalidateTrendingCache();

      logger.info(`Trending searches calculated and cached for ${period} period - ${trendingData.length} entries`);
    } catch (error) {
      logger.error(`Error calculating trending searches for ${period}:`, error);
      throw error;
    }
  }

  /**
   * Get search performance metrics
   * Requirements: 9.3, 9.4
   */
  async getPerformanceMetrics(
    days: number = 30,
    groupBy: 'hour' | 'day' | 'week' = 'day'
  ): Promise<SearchPerformanceMetrics[]> {
    try {
      const cacheKey = `performance:${days}:${groupBy}`;
      
      // Check cache first
      const cached = await this.cacheManager.get<SearchPerformanceMetrics[]>(cacheKey);
      if (cached) {
        logger.debug(`Performance metrics cache hit for ${days} days, grouped by ${groupBy}`);
        return cached;
      }

      // Get from database
      const metrics = await SearchAnalytics.getSearchPerformanceStats(days, groupBy);
      
      // Cache results
      await this.cacheManager.set(cacheKey, metrics, { 
        ttl: this.PERFORMANCE_CACHE_TTL,
        tags: ['performance', `performance:${groupBy}`]
      });

      logger.info(`Performance metrics retrieved for ${days} days, grouped by ${groupBy} - ${metrics.length} data points`);
      
      return metrics;
    } catch (error) {
      logger.error('Error getting performance metrics:', error);
      throw error;
    }
  }

  /**
   * Get popular click targets (most clicked persons)
   * Requirements: 9.4
   */
  async getPopularClickTargets(
    days: number = 7,
    limit: number = 20
  ): Promise<any[]> {
    try {
      const cacheKey = `popular-clicks:${days}:${limit}`;
      
      // Check cache first
      const cached = await this.cacheManager.get<any[]>(cacheKey);
      if (cached) {
        return cached;
      }

      // Get from database
      const popular = await SearchAnalytics.getPopularClickTargets(days, limit);
      
      // Cache results
      await this.cacheManager.set(cacheKey, popular, { 
        ttl: this.PERFORMANCE_CACHE_TTL,
        tags: ['popular-clicks']
      });

      logger.info(`Popular click targets retrieved for ${days} days - ${popular.length} entries`);
      
      return popular;
    } catch (error) {
      logger.error('Error getting popular click targets:', error);
      throw error;
    }
  }

  /**
   * Get user-specific search behavior analytics
   * Requirements: 9.1, 9.4
   */
  async getUserSearchBehavior(
    userId: string,
    days: number = 30
  ): Promise<any> {
    try {
      const cacheKey = `user-behavior:${userId}:${days}`;
      
      // Check cache first
      const cached = await this.cacheManager.get<any>(cacheKey);
      if (cached) {
        return cached;
      }

      // Get from database
      const behavior = await SearchAnalytics.getUserSearchBehavior(userId as any, days);
      const result = behavior[0] || {
        totalSearches: 0,
        uniqueQueryCount: 0,
        avgResponseTime: 0,
        avgClickThroughRate: 0,
        totalTimeSpentMinutes: 0,
        totalClicks: 0,
        avgClicksPerSearch: 0,
        searchTypeDistribution: {},
        deviceTypeDistribution: {}
      };
      
      // Cache results for shorter time since it's user-specific
      await this.cacheManager.set(cacheKey, result, { 
        ttl: 900, // 15 minutes
        tags: [`user:${userId}`, 'user-behavior']
      });

      logger.info(`User search behavior retrieved for user: ${userId}`);
      
      return result;
    } catch (error) {
      logger.error('Error getting user search behavior:', error);
      throw error;
    }
  }

  /**
   * Mark a search as invalid (spam, bot, etc.)
   */
  async markSearchAsInvalid(searchId: string, reason?: string): Promise<void> {
    try {
      const analytics = await SearchAnalytics.findOne({ searchId });
      
      if (!analytics) {
        logger.warn(`Analytics record not found for search ID: ${searchId}`);
        return;
      }

      await analytics.markAsInvalid(reason);
      
      logger.info(`Search marked as invalid: ${searchId} - Reason: ${reason}`);
    } catch (error) {
      logger.error('Error marking search as invalid:', error);
      throw error;
    }
  }

  /**
   * Clean up old analytics data
   */
  async cleanupOldData(retentionDays: number = 90): Promise<void> {
    try {
      const analyticsResult = await SearchAnalytics.cleanupOldAnalytics(retentionDays);
      const trendingResult = await TrendingSearch.cleanupOldTrending(30); // Keep trending for 30 days
      
      logger.info(`Cleanup completed - Analytics: ${analyticsResult.deletedCount}, Trending: ${trendingResult.deletedCount}`);
    } catch (error) {
      logger.error('Error cleaning up old data:', error);
      throw error;
    }
  }

  /**
   * Private helper methods
   */

  private detectBot(userAgent?: string): boolean {
    if (!userAgent) return false;
    
    const botPatterns = [
      /bot/i, /crawler/i, /spider/i, /scraper/i,
      /googlebot/i, /bingbot/i, /slurp/i, /duckduckbot/i,
      /facebookexternalhit/i, /twitterbot/i, /linkedinbot/i,
      /whatsapp/i, /telegram/i
    ];
    
    return botPatterns.some(pattern => pattern.test(userAgent));
  }

  private detectDeviceType(userAgent?: string): 'desktop' | 'mobile' | 'tablet' | 'unknown' {
    if (!userAgent) return 'unknown';
    
    const ua = userAgent.toLowerCase();
    
    if (/tablet|ipad/i.test(ua)) return 'tablet';
    if (/mobile|android|iphone|ipod|blackberry|windows phone/i.test(ua)) return 'mobile';
    if (/desktop|windows|macintosh|linux/i.test(ua)) return 'desktop';
    
    return 'unknown';
  }

  private hashIP(ip?: string): string | undefined {
    if (!ip) return undefined;
    
    // Simple hash for privacy - in production, use proper hashing
    const crypto = require('crypto');
    return crypto.createHash('sha256').update(ip).digest('hex').substring(0, 16);
  }

  private getPeriodBounds(period: 'hourly' | 'daily' | 'weekly'): { periodStart: Date; periodEnd: Date } {
    const now = new Date();
    let periodStart: Date;
    let periodEnd: Date;

    switch (period) {
      case 'hourly':
        periodStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours(), 0, 0, 0);
        periodEnd = new Date(periodStart.getTime() + 60 * 60 * 1000);
        break;
      case 'weekly':
        const dayOfWeek = now.getDay();
        periodStart = new Date(now.getTime() - dayOfWeek * 24 * 60 * 60 * 1000);
        periodStart.setHours(0, 0, 0, 0);
        periodEnd = new Date(periodStart.getTime() + 7 * 24 * 60 * 60 * 1000);
        break;
      case 'daily':
      default:
        periodStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
        periodEnd = new Date(periodStart.getTime() + 24 * 60 * 60 * 1000);
    }

    return { periodStart, periodEnd };
  }

  private getDaysForPeriod(period: 'hourly' | 'daily' | 'weekly'): number {
    switch (period) {
      case 'hourly': return 1;
      case 'daily': return 7;
      case 'weekly': return 30;
      default: return 7;
    }
  }

  private async calculateGrowthRates(
    currentData: any[],
    period: 'hourly' | 'daily' | 'weekly'
  ): Promise<any[]> {
    try {
      // Get previous period data for comparison
      const { periodStart: prevStart, periodEnd: prevEnd } = this.getPreviousPeriodBounds(period);
      
      const previousTrending = await TrendingSearch.findOne({
        period,
        periodStart: prevStart,
        periodEnd: prevEnd,
        isActive: true
      });

      return currentData.map(current => {
        let growthRate = 0;
        
        if (previousTrending) {
          const previous = previousTrending.trendingSearches.find(
            item => item.normalizedQuery === current.query.toLowerCase().trim()
          );
          
          if (previous && previous.searchCount > 0) {
            growthRate = ((current.searchCount - previous.searchCount) / previous.searchCount) * 100;
          } else if (current.searchCount > 0) {
            growthRate = 100; // New trending search
          }
        }
        
        return {
          ...current,
          growthRate: Math.round(growthRate * 100) / 100
        };
      });
    } catch (error) {
      logger.error('Error calculating growth rates:', error);
      // Return data without growth rates if calculation fails
      return currentData.map(item => ({ ...item, growthRate: 0 }));
    }
  }

  private getPreviousPeriodBounds(period: 'hourly' | 'daily' | 'weekly'): { periodStart: Date; periodEnd: Date } {
    const current = this.getPeriodBounds(period);
    const duration = current.periodEnd.getTime() - current.periodStart.getTime();
    
    return {
      periodStart: new Date(current.periodStart.getTime() - duration),
      periodEnd: new Date(current.periodEnd.getTime() - duration)
    };
  }

  private async getTrendingMetadata(periodStart: Date, periodEnd: Date): Promise<any> {
    try {
      const metadata = await SearchAnalytics.aggregate([
        {
          $match: {
            searchedAt: { $gte: periodStart, $lt: periodEnd },
            isValid: true,
            isBot: false
          }
        },
        {
          $group: {
            _id: null,
            totalSearches: { $sum: 1 },
            uniqueUsers: { $addToSet: '$userId' },
            countries: { $push: '$country' },
            deviceTypes: { $push: '$deviceType' }
          }
        },
        {
          $project: {
            totalSearches: 1,
            uniqueUsers: { $size: '$uniqueUsers' },
            geographicBreakdown: {
              $map: {
                input: { $setUnion: ['$countries', []] },
                as: 'country',
                in: {
                  country: '$$country',
                  searchCount: {
                    $size: {
                      $filter: {
                        input: '$countries',
                        cond: { $eq: ['$$this', '$$country'] }
                      }
                    }
                  }
                }
              }
            },
            deviceBreakdown: {
              $map: {
                input: { $setUnion: ['$deviceTypes', []] },
                as: 'device',
                in: {
                  deviceType: '$$device',
                  searchCount: {
                    $size: {
                      $filter: {
                        input: '$deviceTypes',
                        cond: { $eq: ['$$this', '$$device'] }
                      }
                    }
                  }
                }
              }
            },
            _id: 0
          }
        }
      ]);

      const result = metadata[0] || { totalSearches: 0, uniqueUsers: 0 };
      
      // Calculate percentages for breakdowns
      if (result.geographicBreakdown) {
        result.geographicBreakdown = result.geographicBreakdown
          .filter((item: any) => item.country && item.searchCount > 0)
          .map((item: any) => ({
            ...item,
            percentage: Math.round((item.searchCount / result.totalSearches) * 100 * 100) / 100
          }))
          .sort((a: any, b: any) => b.searchCount - a.searchCount)
          .slice(0, 10);
      }
      
      if (result.deviceBreakdown) {
        result.deviceBreakdown = result.deviceBreakdown
          .filter((item: any) => item.deviceType && item.searchCount > 0)
          .map((item: any) => ({
            ...item,
            percentage: Math.round((item.searchCount / result.totalSearches) * 100 * 100) / 100
          }))
          .sort((a: any, b: any) => b.searchCount - a.searchCount);
      }

      return result;
    } catch (error) {
      logger.error('Error getting trending metadata:', error);
      return { totalSearches: 0, uniqueUsers: 0 };
    }
  }

  private async invalidateTrendingCache(): Promise<void> {
    try {
      await this.cacheManager.invalidateByTags(['trending', 'performance', 'popular-clicks']);
    } catch (error) {
      logger.error('Error invalidating trending cache:', error);
    }
  }
}