import { SearchService } from '../services/SearchService';
import { SearchAnalyticsService } from '../services/SearchAnalyticsService';
import { TrendingCalculationService } from '../services/TrendingCalculationService';
import { connectDB } from '../config/database';
import logger from '../utils/logger';

/**
 * Example demonstrating search analytics and trending functionality
 * Requirements: 9.3, 9.4
 */
async function demonstrateSearchAnalytics() {
  try {
    // Connect to database
    await connectDB();
    
    // Initialize services
    const searchService = new SearchService();
    const analyticsService = new SearchAnalyticsService();
    const trendingService = new TrendingCalculationService();

    console.log('🔍 Search Analytics Demo Starting...\n');

    // Simulate multiple searches with different contexts
    const searches = [
      { query: 'Elon Musk', userId: 'user-1', deviceType: 'desktop' },
      { query: 'Bill Gates', userId: 'user-2', deviceType: 'mobile' },
      { query: 'Elon Musk', userId: 'user-3', deviceType: 'desktop' },
      { query: 'Steve Jobs', userId: 'user-1', deviceType: 'tablet' },
      { query: 'Elon Musk', userId: 'user-4', deviceType: 'mobile' }
    ];

    const searchResults = [];

    // Perform searches and track analytics
    for (const search of searches) {
      console.log(`🔎 Searching for: "${search.query}" (User: ${search.userId}, Device: ${search.deviceType})`);
      
      const context = {
        sessionId: `session-${search.userId}-${Date.now()}`,
        userAgent: getUserAgent(search.deviceType),
        ipAddress: getRandomIP(),
        referrer: 'https://example.com'
      };

      const result = await searchService.searchPerson(
        search.query,
        search.userId,
        { limit: 5 },
        context
      );

      searchResults.push({
        ...result,
        userId: search.userId,
        query: search.query,
        searchStartTime: Date.now()
      });

      console.log(`   ✅ Found ${result.results.length} results (Search ID: ${result.searchId})`);
    }

    // Simulate click-through events
    console.log('\n👆 Simulating click-through events...');
    
    for (let i = 0; i < searchResults.length; i++) {
      const searchResult = searchResults[i];
      
      if (searchResult.results.length > 0 && Math.random() > 0.3) { // 70% click rate
        const clickedResult = searchResult.results[0]; // Click first result
        const timeToClick = Math.random() * 5000 + 1000; // 1-6 seconds
        
        await searchService.trackClick(
          searchResult.searchId,
          clickedResult.personId,
          clickedResult.name,
          1,
          searchResult.searchStartTime
        );
        
        console.log(`   👆 User ${searchResult.userId} clicked on "${clickedResult.name}"`);
        
        // Simulate time spent viewing
        const timeSpent = Math.random() * 60 + 10; // 10-70 seconds
        await searchService.updateTimeSpent(searchResult.searchId, timeSpent);
        
        console.log(`   ⏱️  Spent ${Math.round(timeSpent)} seconds viewing results`);
      }
    }

    // Calculate trending searches
    console.log('\n📈 Calculating trending searches...');
    await trendingService.calculateTrending('daily');
    console.log('   ✅ Daily trending calculated');

    // Get trending searches
    console.log('\n🔥 Top Trending Searches:');
    const trending = await searchService.getTrendingSearches('daily', 5);
    
    trending.forEach((trend, index) => {
      console.log(`   ${index + 1}. "${trend.query}" - ${trend.searchCount} searches (Score: ${trend.trendScore})`);
    });

    // Get performance metrics
    console.log('\n📊 Performance Metrics (Last 7 days):');
    const metrics = await searchService.getPerformanceMetrics(7, 'day');
    
    if (metrics.length > 0) {
      const todayMetrics = metrics[0];
      console.log(`   • Total Searches: ${todayMetrics.totalSearches}`);
      console.log(`   • Avg Response Time: ${todayMetrics.avgResponseTime}ms`);
      console.log(`   • Avg Cache Hit Rate: ${todayMetrics.avgCacheHitRate}%`);
      console.log(`   • Avg Click-Through Rate: ${todayMetrics.avgClickThroughRate}%`);
      console.log(`   • Error Rate: ${todayMetrics.errorRate}%`);
    }

    // Get popular click targets
    console.log('\n🎯 Popular Click Targets:');
    const popular = await searchService.getPopularClickTargets(7, 5);
    
    popular.forEach((target, index) => {
      console.log(`   ${index + 1}. ${target.personName} - ${target.clickCount} clicks (Avg rank: ${target.avgRank})`);
    });

    // Get user behavior for a specific user
    console.log('\n👤 User Behavior Analysis (User: user-1):');
    const behavior = await searchService.getUserSearchBehavior('user-1', 30);
    
    console.log(`   • Total Searches: ${behavior.totalSearches}`);
    console.log(`   • Unique Queries: ${behavior.uniqueQueryCount}`);
    console.log(`   • Avg Response Time: ${behavior.avgResponseTime}ms`);
    console.log(`   • Avg Click-Through Rate: ${behavior.avgClickThroughRate}%`);
    console.log(`   • Total Time Spent: ${behavior.totalTimeSpentMinutes} minutes`);
    console.log(`   • Avg Clicks per Search: ${behavior.avgClicksPerSearch}`);
    
    if (behavior.searchTypeDistribution) {
      console.log('   • Search Types:', Object.entries(behavior.searchTypeDistribution)
        .map(([type, count]) => `${type}: ${count}`)
        .join(', '));
    }
    
    if (behavior.deviceTypeDistribution) {
      console.log('   • Device Types:', Object.entries(behavior.deviceTypeDistribution)
        .map(([device, count]) => `${device}: ${count}`)
        .join(', '));
    }

    console.log('\n✅ Search Analytics Demo Completed!');
    
  } catch (error) {
    console.error('❌ Error in search analytics demo:', error);
    logger.error('Search analytics demo error:', error);
  }
}

/**
 * Helper function to generate user agent based on device type
 */
function getUserAgent(deviceType: string): string {
  const userAgents = {
    desktop: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
    mobile: 'Mozilla/5.0 (iPhone; CPU iPhone OS 14_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/14.0 Mobile/15E148 Safari/604.1',
    tablet: 'Mozilla/5.0 (iPad; CPU OS 14_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/14.0 Mobile/15E148 Safari/604.1'
  };
  
  return userAgents[deviceType as keyof typeof userAgents] || userAgents.desktop;
}

/**
 * Helper function to generate random IP address
 */
function getRandomIP(): string {
  return `192.168.${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 255)}`;
}

/**
 * Example of setting up trending calculation scheduler
 */
async function setupTrendingScheduler() {
  console.log('⚙️  Setting up trending calculation scheduler...');
  
  const trendingService = new TrendingCalculationService({
    enableHourlyCalculation: true,
    enableDailyCalculation: true,
    enableWeeklyCalculation: true,
    autoStartScheduler: false, // Don't auto-start in example
    retentionDays: 90
  });

  // Get scheduler status
  const status = trendingService.getSchedulerStatus();
  console.log('📋 Scheduler Configuration:');
  console.log(`   • Hourly Calculation: ${status.config.enableHourlyCalculation ? '✅' : '❌'}`);
  console.log(`   • Daily Calculation: ${status.config.enableDailyCalculation ? '✅' : '❌'}`);
  console.log(`   • Weekly Calculation: ${status.config.enableWeeklyCalculation ? '✅' : '❌'}`);
  console.log(`   • Data Retention: ${status.config.retentionDays} days`);
  console.log(`   • Scheduler Running: ${status.isRunning ? '✅' : '❌'}`);

  // Manually trigger calculation for demo
  console.log('\n🔄 Manually triggering trending calculations...');
  
  try {
    await trendingService.calculateTrending('daily');
    console.log('   ✅ Daily trending calculation completed');
    
    await trendingService.calculateTrending('weekly');
    console.log('   ✅ Weekly trending calculation completed');
  } catch (error) {
    console.error('   ❌ Error in trending calculation:', error);
  }

  // Get calculation stats
  const stats = await trendingService.getCalculationStats(7);
  console.log('\n📈 Calculation Statistics:');
  console.log(`   • Total Calculations: ${stats.totalCalculations}`);
  console.log(`   • Successful: ${stats.successfulCalculations}`);
  console.log(`   • Failed: ${stats.failedCalculations}`);
  console.log(`   • Avg Calculation Time: ${stats.avgCalculationTime}ms`);
}

// Run the demo if this file is executed directly
if (require.main === module) {
  demonstrateSearchAnalytics()
    .then(() => setupTrendingScheduler())
    .then(() => {
      console.log('\n🎉 All demos completed successfully!');
      process.exit(0);
    })
    .catch((error) => {
      console.error('❌ Demo failed:', error);
      process.exit(1);
    });
}

export {
  demonstrateSearchAnalytics,
  setupTrendingScheduler
};