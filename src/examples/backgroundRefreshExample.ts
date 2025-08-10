/**
 * Example demonstrating the background data refresh system
 * This shows how to use the BackgroundJobQueue and DataRefreshScheduler
 * to implement automatic cache updates and data refresh operations.
 */

import { backgroundJobQueue } from '../services/BackgroundJobQueue';
import { dataRefreshScheduler } from '../services/DataRefreshScheduler';
import { JobPriority } from '../models/BackgroundJob';
import database from '../config/database';
import logger from '../utils/logger';

/**
 * Example: Basic background refresh operations
 */
async function basicRefreshExample() {
  console.log('\n=== Basic Background Refresh Example ===');
  
  try {
    // Connect to database
    await database.connect();
    
    // 1. Schedule a data refresh for a specific person
    const personId = 'example-person-123';
    const personName = 'John Doe';
    
    const refreshJobId = await backgroundJobQueue.scheduleDataRefresh(
      personId,
      personName,
      JobPriority.HIGH
    );
    
    console.log(`✓ Scheduled data refresh job: ${refreshJobId}`);
    
    // 2. Schedule an incremental update for specific fields
    const incrementalJobId = await backgroundJobQueue.scheduleIncrementalUpdate(
      personId,
      personName,
      ['education', 'career'],
      JobPriority.MEDIUM
    );
    
    console.log(`✓ Scheduled incremental update job: ${incrementalJobId}`);
    
    // 3. Check job status
    const refreshStatus = await backgroundJobQueue.getJobStatus(refreshJobId);
    console.log(`✓ Refresh job status: ${refreshStatus?.status}`);
    
    // 4. Get queue statistics
    const queueStats = await backgroundJobQueue.getQueueStats();
    console.log('✓ Queue statistics:', queueStats);
    
  } catch (error) {
    console.error('Error in basic refresh example:', error);
  }
}

/**
 * Example: Scheduler operations
 */
async function schedulerExample() {
  console.log('\n=== Scheduler Example ===');
  
  try {
    // 1. Start the scheduler
    dataRefreshScheduler.start();
    console.log('✓ Data refresh scheduler started');
    
    // 2. Schedule smart refresh (automatically determines priority based on profile age)
    const smartJobId = await dataRefreshScheduler.scheduleSmartRefresh('example-person-456');
    if (smartJobId) {
      console.log(`✓ Scheduled smart refresh job: ${smartJobId}`);
    } else {
      console.log('✓ Smart refresh not needed or failed');
    }
    
    // 3. Schedule immediate refresh
    const immediateJobId = await dataRefreshScheduler.scheduleImmediateRefresh(
      'urgent-person-789',
      'Jane Smith',
      JobPriority.CRITICAL
    );
    console.log(`✓ Scheduled immediate refresh job: ${immediateJobId}`);
    
    // 4. Manually trigger popular profile updates
    const popularJobIds = await dataRefreshScheduler.triggerPopularProfileUpdates();
    console.log(`✓ Triggered ${popularJobIds.length} popular profile updates`);
    
    // 5. Get detailed scheduler status
    const status = await dataRefreshScheduler.getDetailedStatus();
    console.log('✓ Scheduler status:', {
      isRunning: status.isRunning,
      scheduledTasks: status.scheduledTasks,
      queueStats: status.queueStats
    });
    
    // 6. Stop the scheduler
    dataRefreshScheduler.stop();
    console.log('✓ Data refresh scheduler stopped');
    
  } catch (error) {
    console.error('Error in scheduler example:', error);
  }
}

/**
 * Example: Advanced refresh scenarios
 */
async function advancedRefreshExample() {
  console.log('\n=== Advanced Refresh Example ===');
  
  try {
    // 1. Schedule multiple jobs with different priorities
    const jobs = [
      { personId: 'person-1', name: 'Person 1', priority: JobPriority.LOW },
      { personId: 'person-2', name: 'Person 2', priority: JobPriority.MEDIUM },
      { personId: 'person-3', name: 'Person 3', priority: JobPriority.HIGH },
      { personId: 'person-4', name: 'Person 4', priority: JobPriority.CRITICAL }
    ];
    
    const jobIds = [];
    for (const job of jobs) {
      const jobId = await backgroundJobQueue.scheduleDataRefresh(
        job.personId,
        job.name,
        job.priority
      );
      jobIds.push(jobId);
    }
    
    console.log(`✓ Scheduled ${jobIds.length} jobs with different priorities`);
    
    // 2. Schedule incremental updates for different field combinations
    const incrementalUpdates = [
      { fields: ['biographical'], priority: JobPriority.HIGH },
      { fields: ['education', 'career'], priority: JobPriority.MEDIUM },
      { fields: ['achievements'], priority: JobPriority.LOW },
      { fields: ['timeline'], priority: JobPriority.MEDIUM }
    ];
    
    for (const update of incrementalUpdates) {
      const jobId = await backgroundJobQueue.scheduleIncrementalUpdate(
        'multi-update-person',
        'Multi Update Person',
        update.fields,
        update.priority
      );
      console.log(`✓ Scheduled incremental update for fields: ${update.fields.join(', ')}`);
    }
    
    // 3. Monitor queue over time
    console.log('\n--- Queue Monitoring ---');
    for (let i = 0; i < 3; i++) {
      const stats = await backgroundJobQueue.getQueueStats();
      console.log(`Iteration ${i + 1}:`, stats);
      
      // Wait 2 seconds between checks
      await new Promise(resolve => setTimeout(resolve, 2000));
    }
    
    // 4. Clean up old jobs
    const cleanedCount = await backgroundJobQueue.cleanupOldJobs(0); // Clean all completed jobs
    console.log(`✓ Cleaned up ${cleanedCount} old jobs`);
    
  } catch (error) {
    console.error('Error in advanced refresh example:', error);
  }
}

/**
 * Example: Error handling and recovery
 */
async function errorHandlingExample() {
  console.log('\n=== Error Handling Example ===');
  
  try {
    // 1. Try to schedule job for non-existent person
    try {
      const jobId = await backgroundJobQueue.scheduleDataRefresh(
        'non-existent-person',
        'Non Existent Person',
        JobPriority.MEDIUM
      );
      console.log(`✓ Scheduled job for non-existent person: ${jobId}`);
    } catch (error) {
      console.log(`✓ Handled error for non-existent person: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
    
    // 2. Try to get status for non-existent job
    const nonExistentStatus = await backgroundJobQueue.getJobStatus('non-existent-job-id');
    console.log(`✓ Status for non-existent job: ${nonExistentStatus ? 'Found' : 'Not found'}`);
    
    // 3. Test scheduler error handling
    try {
      await dataRefreshScheduler.scheduleSmartRefresh('invalid-person-id');
    } catch (error) {
      console.log(`✓ Handled scheduler error: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
    
  } catch (error) {
    console.error('Error in error handling example:', error);
  }
}

/**
 * Main function to run all examples
 */
async function runBackgroundRefreshExamples() {
  console.log('🚀 Background Data Refresh System Examples');
  console.log('==========================================');
  
  try {
    await basicRefreshExample();
    await schedulerExample();
    await advancedRefreshExample();
    await errorHandlingExample();
    
    console.log('\n✅ All examples completed successfully!');
    
  } catch (error) {
    console.error('❌ Error running examples:', error);
  } finally {
    // Clean up
    try {
      backgroundJobQueue.stopProcessing();
      dataRefreshScheduler.stop();
      await database.disconnect();
      console.log('🧹 Cleanup completed');
    } catch (error) {
      console.error('Error during cleanup:', error);
    }
  }
}

// Export for use in other files
export {
  basicRefreshExample,
  schedulerExample,
  advancedRefreshExample,
  errorHandlingExample,
  runBackgroundRefreshExamples
};

// Run examples if this file is executed directly
if (require.main === module) {
  runBackgroundRefreshExamples()
    .then(() => process.exit(0))
    .catch((error) => {
      console.error('Fatal error:', error);
      process.exit(1);
    });
}