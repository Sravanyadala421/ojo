/**
 * Cache Endpoints Usage Examples
 * Demonstrates how to use the cache management and performance endpoints
 */

import axios from 'axios';

const API_BASE_URL = 'http://localhost:3000/api/cache';

/**
 * Example: Get cache statistics
 */
async function getCacheStats() {
  try {
    console.log('🔍 Fetching cache statistics...');
    
    const response = await axios.get(`${API_BASE_URL}/stats`);
    
    if (response.data.success) {
      const { current, warming, monitoring, trends } = response.data.data;
      
      console.log('📊 Current Cache Stats:');
      console.log(`  - Hit Rate: ${current.hitRate.toFixed(2)}%`);
      console.log(`  - Total Keys: ${current.totalKeys}`);
      console.log(`  - Memory Usage: ${(current.memoryUsage / 1024 / 1024).toFixed(2)} MB`);
      console.log(`  - Avg Response Time: ${current.avgResponseTime.toFixed(2)}ms`);
      
      console.log('\n🔥 Cache Warming Stats:');
      console.log(`  - Total Jobs: ${warming.totalJobs}`);
      console.log(`  - Completed: ${warming.completedJobs}`);
      console.log(`  - Failed: ${warming.failedJobs}`);
      console.log(`  - Avg Duration: ${warming.avgDuration}ms`);
      console.log(`  - Last Run: ${new Date(warming.lastRun).toLocaleString()}`);
    }
  } catch (error) {
    console.error('❌ Error fetching cache stats:', error.response?.data || error.message);
  }
}

/**
 * Example: Check cache health
 */
async function checkCacheHealth() {
  try {
    console.log('🏥 Checking cache health...');
    
    const response = await axios.get(`${API_BASE_URL}/health`);
    
    const statusEmoji = {
      healthy: '✅',
      degraded: '⚠️',
      critical: '❌'
    };
    
    console.log(`${statusEmoji[response.data.data.overall]} Overall Status: ${response.data.data.overall.toUpperCase()}`);
    console.log(`📅 Checked at: ${new Date(response.data.data.timestamp).toLocaleString()}`);
    
    if (response.data.data.recentAlerts && response.data.data.recentAlerts.length > 0) {
      console.log('\n🚨 Recent Alerts:');
      response.data.data.recentAlerts.forEach((alert: any, index: number) => {
        console.log(`  ${index + 1}. [${alert.severity.toUpperCase()}] ${alert.message}`);
      });
    }
  } catch (error) {
    console.error('❌ Error checking cache health:', error.response?.data || error.message);
  }
}

/**
 * Example: Start cache warming for popular profiles
 */
async function warmPopularProfiles() {
  try {
    console.log('🔥 Starting cache warming for popular profiles...');
    
    const response = await axios.post(`${API_BASE_URL}/warm/popular`, {
      limit: 50,
      priority: 'medium'
    });
    
    if (response.data.success) {
      const { queueSize, profilesScheduled, searchesScheduled, priority } = response.data.data;
      
      console.log('✅ Cache warming started successfully!');
      console.log(`  - Queue Size: ${queueSize}`);
      console.log(`  - Profiles Scheduled: ${profilesScheduled}`);
      console.log(`  - Searches Scheduled: ${searchesScheduled}`);
      console.log(`  - Priority: ${priority}`);
    }
  } catch (error) {
    console.error('❌ Error starting cache warming:', error.response?.data || error.message);
  }
}

/**
 * Example: Warm specific profiles and searches
 */
async function warmSpecificContent() {
  try {
    console.log('🎯 Warming specific profiles and searches...');
    
    const response = await axios.post(`${API_BASE_URL}/warm`, {
      profiles: ['elon-musk', 'bill-gates', 'steve-jobs'],
      searches: ['tech entrepreneurs', 'AI pioneers', 'space exploration'],
      priority: 'high'
    });
    
    if (response.data.success) {
      console.log('✅ Specific content warming started!');
      console.log(`  - Scheduled Profiles: ${response.data.data.scheduledProfiles}`);
      console.log(`  - Scheduled Searches: ${response.data.data.scheduledSearches}`);
      console.log(`  - Queue Size: ${response.data.data.queueSize}`);
    }
  } catch (error) {
    console.error('❌ Error warming specific content:', error.response?.data || error.message);
  }
}

/**
 * Example: Check warming status
 */
async function checkWarmingStatus() {
  try {
    console.log('📊 Checking cache warming status...');
    
    const response = await axios.get(`${API_BASE_URL}/warm/status`);
    
    if (response.data.success) {
      const { isInProgress, queueSize, stats } = response.data.data;
      
      console.log(`🔄 Warming in Progress: ${isInProgress ? 'Yes' : 'No'}`);
      console.log(`📋 Queue Size: ${queueSize}`);
      console.log(`📈 Success Rate: ${((stats.completedJobs / stats.totalJobs) * 100).toFixed(2)}%`);
      console.log(`⏱️  Avg Duration: ${stats.avgDuration}ms`);
    }
  } catch (error) {
    console.error('❌ Error checking warming status:', error.response?.data || error.message);
  }
}

/**
 * Example: Invalidate cache by pattern
 */
async function invalidateCacheByPattern() {
  try {
    console.log('🗑️  Invalidating cache by pattern...');
    
    const response = await axios.delete(`${API_BASE_URL}/invalidate`, {
      data: {
        pattern: 'person:test-*'
      }
    });
    
    if (response.data.success) {
      console.log('✅ Cache invalidation completed!');
      console.log(`  - Total Deleted: ${response.data.data.totalDeleted}`);
      console.log(`  - Operations: ${response.data.data.operations.join(', ')}`);
    }
  } catch (error) {
    console.error('❌ Error invalidating cache:', error.response?.data || error.message);
  }
}

/**
 * Example: Refresh specific cache entries
 */
async function refreshCacheEntries() {
  try {
    console.log('🔄 Refreshing specific cache entries...');
    
    const response = await axios.post(`${API_BASE_URL}/refresh`, {
      profileIds: ['elon-musk', 'bill-gates'],
      searchQueries: ['tech entrepreneurs']
    });
    
    if (response.data.success) {
      console.log('✅ Cache refresh completed!');
      console.log(`  - Refreshed: ${response.data.data.refreshedCount}`);
      console.log(`  - Failed: ${response.data.data.failedCount}`);
      
      if (response.data.data.refreshedKeys.length > 0) {
        console.log('  - Keys refreshed:');
        response.data.data.refreshedKeys.forEach((key: string, index: number) => {
          console.log(`    ${index + 1}. ${key}`);
        });
      }
    }
  } catch (error) {
    console.error('❌ Error refreshing cache:', error.response?.data || error.message);
  }
}

/**
 * Example: Perform cache cleanup
 */
async function performCacheCleanup() {
  try {
    console.log('🧹 Performing cache cleanup...');
    
    const response = await axios.post(`${API_BASE_URL}/cleanup`, {
      force: false // Set to true to also clean monitoring data
    });
    
    if (response.data.success) {
      console.log('✅ Cache cleanup completed!');
      console.log(`  - Cache Entries Deleted: ${response.data.data.cacheEntriesDeleted}`);
      console.log(`  - Monitoring Entries Deleted: ${response.data.data.monitoringEntriesDeleted}`);
    }
  } catch (error) {
    console.error('❌ Error performing cleanup:', error.response?.data || error.message);
  }
}

/**
 * Example: Get monitoring data
 */
async function getMonitoringData() {
  try {
    console.log('📊 Fetching monitoring data...');
    
    const response = await axios.get(`${API_BASE_URL}/monitoring`, {
      params: {
        period: 'daily',
        days: 7,
        includeAlerts: true,
        includeTopKeys: true
      }
    });
    
    if (response.data.success) {
      const { period, days, entries, alerts, topKeys } = response.data.data;
      
      console.log(`📈 Monitoring Data (${period}, last ${days} days):`);
      console.log(`  - Entries: ${entries.length}`);
      
      if (alerts && alerts.length > 0) {
        console.log(`  - Recent Alerts: ${alerts.length}`);
        alerts.slice(0, 3).forEach((alert: any, index: number) => {
          console.log(`    ${index + 1}. [${alert.severity}] ${alert.message}`);
        });
      }
      
      if (topKeys && topKeys.length > 0) {
        console.log('  - Top Performing Keys:');
        topKeys.slice(0, 5).forEach((key: any, index: number) => {
          console.log(`    ${index + 1}. ${key.key} (${key.hits} hits)`);
        });
      }
    }
  } catch (error) {
    console.error('❌ Error fetching monitoring data:', error.response?.data || error.message);
  }
}

/**
 * Example: Get comprehensive system status
 */
async function getSystemStatus() {
  try {
    console.log('🖥️  Fetching comprehensive system status...');
    
    const response = await axios.get(`${API_BASE_URL}/system/status`);
    
    if (response.data.success) {
      const { health, services, database, performance, features } = response.data.data;
      
      console.log(`🏥 System Health: ${health.status.toUpperCase()}`);
      console.log(`⏱️  Uptime: ${Math.floor(health.uptime / 1000 / 60)} minutes`);
      console.log(`🌍 Environment: ${health.environment}`);
      console.log(`📦 Version: ${health.version}`);
      
      console.log('\n🔧 Services:');
      services.forEach((service: any) => {
        const statusEmoji = service.status === 'healthy' ? '✅' : 
                           service.status === 'degraded' ? '⚠️' : '❌';
        console.log(`  ${statusEmoji} ${service.name}: ${service.status} (${service.responseTime}ms)`);
      });
      
      console.log('\n💾 Database:');
      console.log(`  - Total Documents: ${database.totalDocuments}`);
      console.log(`  - Users: ${database.collections.users}`);
      console.log(`  - Profiles: ${database.collections.profiles}`);
      console.log(`  - Cache Entries: ${database.collections.cacheEntries}`);
      
      console.log('\n⚡ Performance:');
      console.log(`  - Memory Usage: ${performance.memory.percentage.toFixed(2)}%`);
      console.log(`  - Cache Hit Rate: ${performance.cache.hitRate.toFixed(2)}%`);
      console.log(`  - Avg Response Time: ${performance.requests.avgResponseTime.toFixed(2)}ms`);
      
      console.log('\n🚀 Features:');
      console.log(`  - Cache Warming: ${features.cacheWarming.enabled ? 'Enabled' : 'Disabled'}`);
      console.log(`  - Warming In Progress: ${features.cacheWarming.inProgress ? 'Yes' : 'No'}`);
      console.log(`  - Queue Size: ${features.cacheWarming.queueSize}`);
    }
  } catch (error) {
    console.error('❌ Error fetching system status:', error.response?.data || error.message);
  }
}

/**
 * Run all examples
 */
async function runAllExamples() {
  console.log('🚀 Running Cache Endpoints Examples\n');
  
  try {
    await getCacheStats();
    console.log('\n' + '='.repeat(50) + '\n');
    
    await checkCacheHealth();
    console.log('\n' + '='.repeat(50) + '\n');
    
    await checkWarmingStatus();
    console.log('\n' + '='.repeat(50) + '\n');
    
    await getMonitoringData();
    console.log('\n' + '='.repeat(50) + '\n');
    
    await getSystemStatus();
    console.log('\n' + '='.repeat(50) + '\n');
    
    // Uncomment these to test write operations
    // await warmPopularProfiles();
    // await warmSpecificContent();
    // await invalidateCacheByPattern();
    // await refreshCacheEntries();
    // await performCacheCleanup();
    
    console.log('✅ All examples completed successfully!');
  } catch (error) {
    console.error('❌ Error running examples:', error);
  }
}

// Export functions for individual use
export {
  getCacheStats,
  checkCacheHealth,
  warmPopularProfiles,
  warmSpecificContent,
  checkWarmingStatus,
  invalidateCacheByPattern,
  refreshCacheEntries,
  performCacheCleanup,
  getMonitoringData,
  getSystemStatus,
  runAllExamples
};

// Run examples if this file is executed directly
if (require.main === module) {
  runAllExamples().catch(console.error);
}