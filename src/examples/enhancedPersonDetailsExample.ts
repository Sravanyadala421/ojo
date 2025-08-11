/**
 * Example demonstrating the enhanced getPersonDetails functionality
 * Shows cache-first strategy, partial loading, and freshness checking
 */

import { SearchService } from '../services/SearchService';
import logger from '../utils/logger';

/**
 * Example usage of enhanced getPersonDetails method
 */
export async function demonstrateEnhancedPersonDetails() {
  const searchService = new SearchService();

  try {
    console.log('=== Enhanced Person Details Retrieval Examples ===\n');

    // Example 1: Basic usage with cache-first strategy
    console.log('1. Basic retrieval with cache-first strategy:');
    const basicResult = await searchService.getPersonDetails('john-doe-123');
    console.log(`Retrieved person: ${basicResult?.biographical.fullName || 'Not found'}`);
    console.log(`Cache strategy: Checks cache first, falls back to database\n`);

    // Example 2: Partial data loading for performance
    console.log('2. Partial data loading (only biographical and education):');
    const partialResult = await searchService.getPersonDetails('john-doe-123', {
      fields: ['biographical', 'education'],
      checkFreshness: false
    });
    
    if (partialResult) {
      console.log(`Name: ${partialResult.biographical.fullName}`);
      console.log(`Education entries: ${partialResult.education?.length || 0}`);
      console.log(`Career entries: ${partialResult.career?.length || 'Not loaded (partial)'}`);
      console.log(`Achievements: ${partialResult.achievements?.length || 'Not loaded (partial)'}`);
    }
    console.log('Performance benefit: Reduced data transfer and faster response\n');

    // Example 3: Freshness checking with background refresh
    console.log('3. Data freshness checking with automatic refresh:');
    const freshResult = await searchService.getPersonDetails('john-doe-123', {
      checkFreshness: true,
      triggerRefreshIfStale: true
    });
    
    if (freshResult) {
      const age = Date.now() - freshResult.updatedAt.getTime();
      const ageInHours = Math.round(age / (1000 * 60 * 60));
      console.log(`Data age: ${ageInHours} hours`);
      console.log(`Freshness check: ${ageInHours < 6 ? 'Fresh' : 'Stale - background refresh triggered'}`);
    }
    console.log('Benefit: Always serves data immediately while ensuring freshness\n');

    // Example 4: Specific field extraction
    console.log('4. Specific nested field extraction:');
    const specificFieldResult = await searchService.getPersonDetails('john-doe-123', {
      fields: ['biographical.occupation', 'biographical.nationality', 'career'],
      checkFreshness: false
    });
    
    if (specificFieldResult) {
      console.log(`Occupation: ${specificFieldResult.biographical.occupation || 'Not specified'}`);
      console.log(`Nationality: ${specificFieldResult.biographical.nationality || 'Not specified'}`);
      console.log(`Career entries: ${specificFieldResult.career?.length || 0}`);
      console.log(`Education: ${specificFieldResult.education ? 'Loaded' : 'Not requested'}`);
    }
    console.log('Benefit: Fine-grained control over data loading\n');

    // Example 5: High-performance mode (no freshness check)
    console.log('5. High-performance mode (skip freshness check):');
    const performanceResult = await searchService.getPersonDetails('john-doe-123', {
      checkFreshness: false
    });
    
    if (performanceResult) {
      console.log(`Retrieved: ${performanceResult.biographical.fullName}`);
      console.log(`Mode: Maximum performance - no freshness validation`);
    }
    console.log('Use case: When speed is critical and data age is acceptable\n');

    // Example 6: Demonstrate caching behavior
    console.log('6. Caching behavior demonstration:');
    const startTime = Date.now();
    
    // First call - likely cache miss
    await searchService.getPersonDetails('jane-smith-456');
    const firstCallTime = Date.now() - startTime;
    
    const secondStartTime = Date.now();
    // Second call - should be cache hit
    await searchService.getPersonDetails('jane-smith-456');
    const secondCallTime = Date.now() - secondStartTime;
    
    console.log(`First call (cache miss): ${firstCallTime}ms`);
    console.log(`Second call (cache hit): ${secondCallTime}ms`);
    console.log(`Performance improvement: ${Math.round((firstCallTime - secondCallTime) / firstCallTime * 100)}%\n`);

    console.log('=== Enhanced Features Summary ===');
    console.log('✓ Cache-first strategy with database fallback');
    console.log('✓ Partial data loading for improved performance');
    console.log('✓ Data freshness checking and validation');
    console.log('✓ Automatic background refresh for stale data');
    console.log('✓ Configurable field selection');
    console.log('✓ Non-blocking view count updates');
    console.log('✓ Comprehensive error handling');
    console.log('✓ Performance monitoring and logging');

  } catch (error) {
    logger.error('Error in enhanced person details example:', error as string);
    console.error('Example failed:', error);
  }
}

/**
 * Example of freshness checking logic
 */
export function demonstrateFreshnessLogic() {
  console.log('\n=== Data Freshness Logic ===');
  
  const now = Date.now();
  const scenarios = [
    { age: 2, unit: 'hours', expected: 'fresh' },
    { age: 8, unit: 'hours', expected: 'moderate' },
    { age: 2, unit: 'days', expected: 'stale' },
    { age: 10, unit: 'days', expected: 'very_stale' }
  ];

  scenarios.forEach(scenario => {
    const ageMs = scenario.age * (scenario.unit === 'hours' ? 60 * 60 * 1000 : 24 * 60 * 60 * 1000);
    const updatedAt = new Date(now - ageMs);
    
    console.log(`Data ${scenario.age} ${scenario.unit} old:`);
    console.log(`  Status: ${scenario.expected}`);
    console.log(`  Action: ${scenario.expected === 'fresh' ? 'none' : 'background_refresh'}`);
    console.log(`  Updated: ${updatedAt.toISOString()}`);
    console.log('');
  });

  console.log('Additional factors:');
  console.log('• High popularity profiles (>800): More frequent refresh');
  console.log('• Low completeness (<70%): Triggers refresh');
  console.log('• Multiple sources: Higher confidence, less frequent refresh');
}

/**
 * Example of performance optimization techniques
 */
export function demonstratePerformanceOptimizations() {
  console.log('\n=== Performance Optimizations ===');
  
  console.log('1. Partial Loading Benefits:');
  console.log('   • Reduced network transfer');
  console.log('   • Faster JSON parsing');
  console.log('   • Lower memory usage');
  console.log('   • Improved cache efficiency');
  
  console.log('\n2. Cache Strategy Benefits:');
  console.log('   • Redis: Sub-millisecond retrieval');
  console.log('   • MongoDB fallback: Reliability');
  console.log('   • TTL management: Automatic cleanup');
  console.log('   • Tag-based invalidation: Precise control');
  
  console.log('\n3. Background Refresh Benefits:');
  console.log('   • Non-blocking user experience');
  console.log('   • Intelligent scheduling');
  console.log('   • Priority-based processing');
  console.log('   • Graceful degradation');
  
  console.log('\n4. Monitoring and Analytics:');
  console.log('   • Cache hit/miss ratios');
  console.log('   • Response time tracking');
  console.log('   • Freshness metrics');
  console.log('   • Error rate monitoring');
}

// Export for use in other examples or tests
export { SearchService };

// Run examples if this file is executed directly
if (require.main === module) {
  demonstrateEnhancedPersonDetails()
    .then(() => {
      demonstrateFreshnessLogic();
      demonstratePerformanceOptimizations();
    })
    .catch(console.error);
}