import { SearchAnalyticsService } from '../services/SearchAnalyticsService';
import { SearchAnalytics } from '../models/SearchAnalytics';
import { TrendingSearch } from '../models/TrendingSearch';
import { CacheManager } from '../services/CacheManager';

// Mock dependencies
jest.mock('../models/SearchAnalytics');
jest.mock('../models/TrendingSearch');
jest.mock('../services/CacheManager');
jest.mock('../utils/logger');

const mockSearchAnalytics = SearchAnalytics as jest.Mocked<typeof SearchAnalytics>;
const mockTrendingSearch = TrendingSearch as jest.Mocked<typeof TrendingSearch>;
const mockCacheManagerClass = CacheManager as jest.MockedClass<typeof CacheManager>;

describe('SearchAnalyticsService', () => {
  let service: SearchAnalyticsService;
  let mockCacheManager: jest.Mocked<CacheManager>;

  beforeEach(() => {
    jest.clearAllMocks();
    
    // Setup cache manager mock
    mockCacheManager = {
      get: jest.fn(),
      set: jest.fn(),
      delete: jest.fn(),
      clear: jest.fn(),
      invalidateByTags: jest.fn(),
      getStats: jest.fn()
    } as jest.Mocked<CacheManager>;
    
    mockCacheManagerClass.mockImplementation(() => mockCacheManager);
    
    service = new SearchAnalyticsService();
  });

  describe('trackSearch', () => {
    it('should track a search with performance metrics', async () => {
      const mockCreate = jest.fn().mockResolvedValue({ searchId: 'test-search-id' });
      mockSearchAnalytics.create = mockCreate;

      const searchData = {
        query: 'John Doe',
        searchType: 'name' as const,
        performance: {
          responseTime: 150,
          cacheHitRate: 80,
          apiCallsUsed: 2,
          resultsReturned: 5
        },
        context: {
          userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          ipAddress: '192.168.1.1',
          deviceType: 'desktop' as const
        }
      };

      const searchId = await service.trackSearch(searchData);

      expect(mockCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          query: 'John Doe',
          searchType: 'name',
          performance: expect.objectContaining({
            responseTime: 150,
            cacheHitRate: 80,
            apiCallsUsed: 2,
            resultsReturned: 5
          }),
          deviceType: 'desktop',
          isBot: false,
          isValid: true
        })
      );
      expect(typeof searchId).toBe('string');
    });

    it('should detect bot traffic', async () => {
      const mockCreate = jest.fn().mockResolvedValue({ searchId: 'test-search-id' });
      mockSearchAnalytics.create = mockCreate;

      const searchData = {
        query: 'John Doe',
        performance: {
          responseTime: 150,
          cacheHitRate: 80,
          apiCallsUsed: 2,
          resultsReturned: 5
        },
        context: {
          userAgent: 'Googlebot/2.1 (+http://www.google.com/bot.html)'
        }
      };

      await service.trackSearch(searchData);

      expect(mockCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          isBot: true,
          isValid: false
        })
      );
    });

    it('should hash IP addresses for privacy', async () => {
      const mockCreate = jest.fn().mockResolvedValue({ searchId: 'test-search-id' });
      mockSearchAnalytics.create = mockCreate;

      const searchData = {
        query: 'John Doe',
        performance: {
          responseTime: 150,
          cacheHitRate: 80,
          apiCallsUsed: 2,
          resultsReturned: 5
        },
        context: {
          ipAddress: '192.168.1.1'
        }
      };

      await service.trackSearch(searchData);

      expect(mockCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          ipAddress: expect.stringMatching(/^[a-f0-9]{16}$/) // 16-char hex hash
        })
      );
    });
  });

  describe('trackClick', () => {
    it('should track click-through events', async () => {
      const mockAnalytics = {
        addClick: jest.fn().mockResolvedValue(true)
      };
      mockSearchAnalytics.findOne.mockResolvedValue(mockAnalytics);

      const clickData = {
        searchId: 'test-search-id',
        personId: 'person-123',
        personName: 'John Doe',
        rank: 1,
        timeToClick: 2500
      };

      await service.trackClick(clickData);

      expect(mockSearchAnalytics.findOne).toHaveBeenCalledWith({ searchId: 'test-search-id' });
      expect(mockAnalytics.addClick).toHaveBeenCalledWith(
        'person-123',
        'John Doe',
        1,
        2500
      );
    });

    it('should handle missing analytics record gracefully', async () => {
      mockSearchAnalytics.findOne.mockResolvedValue(null);

      const clickData = {
        searchId: 'non-existent-search-id',
        personId: 'person-123',
        personName: 'John Doe',
        rank: 1,
        timeToClick: 2500
      };

      // Should not throw
      await expect(service.trackClick(clickData)).resolves.toBeUndefined();
    });
  });

  describe('getTrendingSearches', () => {
    it('should return cached trending searches', async () => {
      const mockTrending = [
        { query: 'John Doe', searchCount: 100, trendScore: 95 },
        { query: 'Jane Smith', searchCount: 80, trendScore: 85 }
      ];

      mockCacheManager.get.mockResolvedValue(mockTrending);

      const result = await service.getTrendingSearches('daily', 10);

      expect(mockCacheManager.get).toHaveBeenCalledWith('trending:daily:10');
      expect(result).toEqual(mockTrending);
    });

    it('should fetch from database when cache misses', async () => {
      mockCacheManager.get.mockResolvedValue(null);
      
      const mockTrending = [
        { query: 'John Doe', searchCount: 100, trendScore: 95 }
      ];
      mockTrendingSearch.getCurrentTrending.mockResolvedValue(mockTrending);

      const result = await service.getTrendingSearches('daily', 10);

      expect(mockTrendingSearch.getCurrentTrending).toHaveBeenCalledWith('daily', 10);
      expect(mockCacheManager.set).toHaveBeenCalledWith(
        'trending:daily:10',
        mockTrending,
        expect.objectContaining({ ttl: 3600 })
      );
      expect(result).toEqual(mockTrending);
    });
  });

  describe('calculateTrendingSearches', () => {
    it('should calculate and store trending searches', async () => {
      const mockTrendingData = [
        { query: 'John Doe', searchCount: 100, trendScore: 95 }
      ];
      mockSearchAnalytics.getTrendingSearches.mockResolvedValue(mockTrendingData);
      
      const mockMetadata = { totalSearches: 1000, uniqueUsers: 500 };
      // Mock the private method by spying on the service
      const getTrendingMetadataSpy = jest.spyOn(service as any, 'getTrendingMetadata')
        .mockResolvedValue(mockMetadata);

      const calculateGrowthRatesSpy = jest.spyOn(service as any, 'calculateGrowthRates')
        .mockResolvedValue(mockTrendingData);

      mockTrendingSearch.createOrUpdateTrending.mockResolvedValue(true);

      await service.calculateTrendingSearches('daily');

      expect(mockSearchAnalytics.getTrendingSearches).toHaveBeenCalledWith(7, 50, true);
      expect(calculateGrowthRatesSpy).toHaveBeenCalledWith(mockTrendingData, 'daily');
      expect(mockTrendingSearch.createOrUpdateTrending).toHaveBeenCalled();
    });
  });

  describe('getPerformanceMetrics', () => {
    it('should return cached performance metrics', async () => {
      const mockMetrics = [
        { totalSearches: 100, avgResponseTime: 150, avgClickThroughRate: 25 }
      ];

      mockCacheManager.get.mockResolvedValue(mockMetrics);

      const result = await service.getPerformanceMetrics(30, 'day');

      expect(mockCacheManager.get).toHaveBeenCalledWith('performance:30:day');
      expect(result).toEqual(mockMetrics);
    });

    it('should fetch from database when cache misses', async () => {
      mockCacheManager.get.mockResolvedValue(null);
      
      const mockMetrics = [
        { totalSearches: 100, avgResponseTime: 150, avgClickThroughRate: 25 }
      ];
      mockSearchAnalytics.getSearchPerformanceStats.mockResolvedValue(mockMetrics);

      const result = await service.getPerformanceMetrics(30, 'day');

      expect(mockSearchAnalytics.getSearchPerformanceStats).toHaveBeenCalledWith(30, 'day');
      expect(mockCacheManager.set).toHaveBeenCalledWith(
        'performance:30:day',
        mockMetrics,
        expect.objectContaining({ ttl: 1800 })
      );
      expect(result).toEqual(mockMetrics);
    });
  });

  describe('getUserSearchBehavior', () => {
    it('should return user search behavior analytics', async () => {
      const mockBehavior = {
        totalSearches: 50,
        uniqueQueryCount: 30,
        avgResponseTime: 200,
        avgClickThroughRate: 30,
        totalTimeSpentMinutes: 45,
        totalClicks: 15,
        avgClicksPerSearch: 0.3
      };

      mockCacheManager.get.mockResolvedValue(null);
      mockSearchAnalytics.getUserSearchBehavior.mockResolvedValue([mockBehavior]);

      const result = await service.getUserSearchBehavior('user-123', 30);

      expect(mockSearchAnalytics.getUserSearchBehavior).toHaveBeenCalledWith('user-123', 30);
      expect(result).toEqual(mockBehavior);
    });

    it('should return default values when no data exists', async () => {
      mockCacheManager.get.mockResolvedValue(null);
      mockSearchAnalytics.getUserSearchBehavior.mockResolvedValue([]);

      const result = await service.getUserSearchBehavior('user-123', 30);

      expect(result).toEqual({
        totalSearches: 0,
        uniqueQueryCount: 0,
        avgResponseTime: 0,
        avgClickThroughRate: 0,
        totalTimeSpentMinutes: 0,
        totalClicks: 0,
        avgClicksPerSearch: 0,
        searchTypeDistribution: {},
        deviceTypeDistribution: {}
      });
    });
  });

  describe('updateTimeSpent', () => {
    it('should update time spent on search results', async () => {
      const mockAnalytics = {
        updateTimeSpent: jest.fn().mockResolvedValue(true)
      };
      mockSearchAnalytics.findOne.mockResolvedValue(mockAnalytics);

      await service.updateTimeSpent('test-search-id', 30);

      expect(mockSearchAnalytics.findOne).toHaveBeenCalledWith({ searchId: 'test-search-id' });
      expect(mockAnalytics.updateTimeSpent).toHaveBeenCalledWith(30);
    });
  });

  describe('markSearchAsInvalid', () => {
    it('should mark search as invalid', async () => {
      const mockAnalytics = {
        markAsInvalid: jest.fn().mockResolvedValue(true)
      };
      mockSearchAnalytics.findOne.mockResolvedValue(mockAnalytics);

      await service.markSearchAsInvalid('test-search-id', 'spam');

      expect(mockSearchAnalytics.findOne).toHaveBeenCalledWith({ searchId: 'test-search-id' });
      expect(mockAnalytics.markAsInvalid).toHaveBeenCalledWith('spam');
    });
  });

  describe('cleanupOldData', () => {
    it('should clean up old analytics and trending data', async () => {
      mockSearchAnalytics.cleanupOldAnalytics.mockResolvedValue({ deletedCount: 100 });
      mockTrendingSearch.cleanupOldTrending.mockResolvedValue({ deletedCount: 10 });

      await service.cleanupOldData(90);

      expect(mockSearchAnalytics.cleanupOldAnalytics).toHaveBeenCalledWith(90);
      expect(mockTrendingSearch.cleanupOldTrending).toHaveBeenCalledWith(30);
    });
  });
});