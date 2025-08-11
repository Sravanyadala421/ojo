import { SearchService } from '../services/SearchService';
import { SearchAnalyticsService } from '../services/SearchAnalyticsService';
import { TrendingCalculationService } from '../services/TrendingCalculationService';
import { SearchAnalytics } from '../models/SearchAnalytics';
import { TrendingSearch } from '../models/TrendingSearch';
import { PersonProfile } from '../models/PersonProfile';
import { connectDB, disconnectDB } from '../config/database';

describe('Search Analytics Integration', () => {
  let searchService: SearchService;
  let analyticsService: SearchAnalyticsService;
  let trendingService: TrendingCalculationService;

  beforeAll(async () => {
    await connectDB();
  });

  afterAll(async () => {
    await disconnectDB();
  });

  beforeEach(async () => {
    // Clean up test data
    await SearchAnalytics.deleteMany({});
    await TrendingSearch.deleteMany({});
    
    searchService = new SearchService();
    analyticsService = new SearchAnalyticsService();
    trendingService = new TrendingCalculationService({
      autoStartScheduler: false
    });
  });

  afterEach(async () => {
    // Clean up test data
    await SearchAnalytics.deleteMany({});
    await TrendingSearch.deleteMany({});
  });

  describe('End-to-End Search Analytics Flow', () => {
    it('should track search, clicks, and generate trending data', async () => {
      // Create test person profiles
      const testPerson1 = await PersonProfile.create({
        personId: 'test-person-1',
        biographical: {
          fullName: 'John Doe',
          firstName: 'John',
          lastName: 'Doe',
          occupation: 'Software Engineer'
        },
        isActive: true,
        isPublic: true,
        popularityScore: 100
      });

      const testPerson2 = await PersonProfile.create({
        personId: 'test-person-2',
        biographical: {
          fullName: 'Jane Smith',
          firstName: 'Jane',
          lastName: 'Smith',
          occupation: 'Data Scientist'
        },
        isActive: true,
        isPublic: true,
        popularityScore: 90
      });

      // Simulate multiple searches
      const searchContext = {
        sessionId: 'test-session-1',
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        ipAddress: '192.168.1.1'
      };

      // Search 1: John Doe (popular search)
      const search1 = await searchService.searchPerson(
        'John Doe',
        'user-123',
        {},
        searchContext
      );
      expect(search1.searchId).toBeDefined();
      expect(search1.results.length).toBeGreaterThan(0);

      // Track click on first result
      await searchService.trackClick(
        search1.searchId,
        'test-person-1',
        'John Doe',
        1,
        Date.now() - 2000 // 2 seconds ago
      );

      // Search 2: Jane Smith
      const search2 = await searchService.searchPerson(
        'Jane Smith',
        'user-456',
        {},
        { ...searchContext, sessionId: 'test-session-2' }
      );
      expect(search2.searchId).toBeDefined();

      // Search 3: Another John Doe search (to make it trending)
      const search3 = await searchService.searchPerson(
        'John Doe',
        'user-789',
        {},
        { ...searchContext, sessionId: 'test-session-3' }
      );

      // Track click on second search
      await searchService.trackClick(
        search3.searchId,
        'test-person-1',
        'John Doe',
        1,
        Date.now() - 1500
      );

      // Update time spent on search results
      await searchService.updateTimeSpent(search1.searchId, 30);
      await searchService.updateTimeSpent(search3.searchId, 45);

      // Verify analytics data was created
      const analyticsCount = await SearchAnalytics.countDocuments();
      expect(analyticsCount).toBe(3);

      // Verify search analytics details
      const johnDoeSearches = await SearchAnalytics.find({
        normalizedQuery: 'john doe'
      });
      expect(johnDoeSearches).toHaveLength(2);

      // Check click tracking
      const searchWithClicks = await SearchAnalytics.findOne({
        searchId: search1.searchId
      });
      expect(searchWithClicks?.totalClicks).toBe(1);
      expect(searchWithClicks?.clickThroughData).toHaveLength(1);
      expect(searchWithClicks?.clickThroughData[0]?.personId).toBe('test-person-1');
      expect(searchWithClicks?.timeSpentOnResults).toBe(30);

      // Calculate trending searches
      await trendingService.calculateTrending('daily');

      // Verify trending data was generated
      const trendingCount = await TrendingSearch.countDocuments();
      expect(trendingCount).toBe(1);

      const trendingData = await TrendingSearch.findOne({ period: 'daily' });
      expect(trendingData?.trendingSearches).toBeDefined();
      expect(trendingData?.trendingSearches.length).toBeGreaterThan(0);

      // John Doe should be the top trending search
      const topTrending = trendingData?.trendingSearches[0];
      expect(topTrending?.query).toBe('john doe');
      expect(topTrending?.searchCount).toBe(2);
    });

    it('should provide performance metrics', async () => {
      // Create some test analytics data
      await SearchAnalytics.create({
        searchId: 'perf-test-1',
        query: 'Performance Test',
        normalizedQuery: 'performance test',
        searchType: 'name',
        performance: {
          responseTime: 150,
          cacheHitRate: 80,
          apiCallsUsed: 2,
          resultsReturned: 5,
          errorOccurred: false
        },
        totalClicks: 1,
        clickThroughRate: 20,
        timeSpentOnResults: 30,
        deviceType: 'desktop',
        searchedAt: new Date(),
        isBot: false,
        isValid: true
      });

      await SearchAnalytics.create({
        searchId: 'perf-test-2',
        query: 'Another Test',
        normalizedQuery: 'another test',
        searchType: 'keyword',
        performance: {
          responseTime: 200,
          cacheHitRate: 60,
          apiCallsUsed: 3,
          resultsReturned: 8,
          errorOccurred: false
        },
        totalClicks: 2,
        clickThroughRate: 25,
        timeSpentOnResults: 45,
        deviceType: 'mobile',
        searchedAt: new Date(),
        isBot: false,
        isValid: true
      });

      // Get performance metrics
      const metrics = await searchService.getPerformanceMetrics(30, 'day');
      expect(metrics).toBeDefined();
      expect(Array.isArray(metrics)).toBe(true);

      if (metrics.length > 0) {
        const todayMetrics = metrics[0];
        expect(todayMetrics.totalSearches).toBe(2);
        expect(todayMetrics.avgResponseTime).toBe(175); // (150 + 200) / 2
        expect(todayMetrics.avgCacheHitRate).toBe(70); // (80 + 60) / 2
      }
    });

    it('should track user search behavior', async () => {
      const userId = 'behavior-test-user';

      // Create test analytics data for specific user
      await SearchAnalytics.create({
        searchId: 'behavior-test-1',
        userId: userId as any,
        query: 'User Behavior Test 1',
        normalizedQuery: 'user behavior test 1',
        searchType: 'name',
        performance: {
          responseTime: 120,
          cacheHitRate: 90,
          apiCallsUsed: 1,
          resultsReturned: 3,
          errorOccurred: false
        },
        totalClicks: 1,
        clickThroughRate: 33.33,
        timeSpentOnResults: 25,
        deviceType: 'desktop',
        searchedAt: new Date(),
        isBot: false,
        isValid: true
      });

      await SearchAnalytics.create({
        searchId: 'behavior-test-2',
        userId: userId as any,
        query: 'User Behavior Test 2',
        normalizedQuery: 'user behavior test 2',
        searchType: 'occupation',
        performance: {
          responseTime: 180,
          cacheHitRate: 70,
          apiCallsUsed: 2,
          resultsReturned: 6,
          errorOccurred: false
        },
        totalClicks: 0,
        clickThroughRate: 0,
        timeSpentOnResults: 15,
        deviceType: 'mobile',
        searchedAt: new Date(),
        isBot: false,
        isValid: true
      });

      // Get user behavior analytics
      const behavior = await searchService.getUserSearchBehavior(userId, 30);
      
      expect(behavior).toBeDefined();
      expect(behavior.totalSearches).toBe(2);
      expect(behavior.uniqueQueryCount).toBe(2);
      expect(behavior.avgResponseTime).toBe(150); // (120 + 180) / 2
      expect(behavior.totalClicks).toBe(1);
      expect(behavior.avgClicksPerSearch).toBe(0.5); // 1 / 2
      expect(behavior.totalTimeSpentMinutes).toBeCloseTo(0.67, 1); // (25 + 15) / 60

      // Check search type distribution
      expect(behavior.searchTypeDistribution).toBeDefined();
      expect(behavior.searchTypeDistribution.name).toBe(1);
      expect(behavior.searchTypeDistribution.occupation).toBe(1);

      // Check device type distribution
      expect(behavior.deviceTypeDistribution).toBeDefined();
      expect(behavior.deviceTypeDistribution.desktop).toBe(1);
      expect(behavior.deviceTypeDistribution.mobile).toBe(1);
    });

    it('should get popular click targets', async () => {
      // Create analytics with click data
      const analytics1 = await SearchAnalytics.create({
        searchId: 'popular-test-1',
        query: 'Popular Person 1',
        normalizedQuery: 'popular person 1',
        searchType: 'name',
        performance: {
          responseTime: 100,
          cacheHitRate: 100,
          apiCallsUsed: 0,
          resultsReturned: 1,
          errorOccurred: false
        },
        clickThroughData: [{
          personId: 'popular-person-1',
          personName: 'Popular Person 1',
          rank: 1,
          clickedAt: new Date(),
          timeToClick: 2000
        }],
        totalClicks: 1,
        searchedAt: new Date(),
        isBot: false,
        isValid: true
      });

      const analytics2 = await SearchAnalytics.create({
        searchId: 'popular-test-2',
        query: 'Popular Person 1',
        normalizedQuery: 'popular person 1',
        searchType: 'name',
        performance: {
          responseTime: 110,
          cacheHitRate: 100,
          apiCallsUsed: 0,
          resultsReturned: 1,
          errorOccurred: false
        },
        clickThroughData: [{
          personId: 'popular-person-1',
          personName: 'Popular Person 1',
          rank: 1,
          clickedAt: new Date(),
          timeToClick: 1500
        }],
        totalClicks: 1,
        searchedAt: new Date(),
        isBot: false,
        isValid: true
      });

      // Get popular click targets
      const popular = await searchService.getPopularClickTargets(7, 10);
      
      expect(popular).toBeDefined();
      expect(Array.isArray(popular)).toBe(true);
      expect(popular.length).toBeGreaterThan(0);

      const topTarget = popular[0];
      expect(topTarget.personId).toBe('popular-person-1');
      expect(topTarget.personName).toBe('Popular Person 1');
      expect(topTarget.clickCount).toBe(2);
      expect(topTarget.avgRank).toBe(1);
      expect(topTarget.avgTimeToClick).toBe(1750); // (2000 + 1500) / 2
    });

    it('should handle bot detection and filtering', async () => {
      // Track search from bot
      const botSearchId = await analyticsService.trackSearch({
        query: 'Bot Search',
        performance: {
          responseTime: 50,
          cacheHitRate: 0,
          apiCallsUsed: 1,
          resultsReturned: 5
        },
        context: {
          userAgent: 'Googlebot/2.1 (+http://www.google.com/bot.html)'
        }
      });

      // Track search from human
      const humanSearchId = await analyticsService.trackSearch({
        query: 'Human Search',
        performance: {
          responseTime: 150,
          cacheHitRate: 80,
          apiCallsUsed: 1,
          resultsReturned: 3
        },
        context: {
          userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        }
      });

      // Verify bot detection
      const botSearch = await SearchAnalytics.findOne({ searchId: botSearchId });
      const humanSearch = await SearchAnalytics.findOne({ searchId: humanSearchId });

      expect(botSearch?.isBot).toBe(true);
      expect(botSearch?.isValid).toBe(false);
      expect(humanSearch?.isBot).toBe(false);
      expect(humanSearch?.isValid).toBe(true);

      // Calculate trending (should exclude bots)
      await trendingService.calculateTrending('daily');

      const trending = await analyticsService.getTrendingSearches('daily', 10);
      
      // Should only include human search
      const humanTrending = trending.find(t => t.query === 'human search');
      const botTrending = trending.find(t => t.query === 'bot search');

      expect(humanTrending).toBeDefined();
      expect(botTrending).toBeUndefined();
    });
  });
});