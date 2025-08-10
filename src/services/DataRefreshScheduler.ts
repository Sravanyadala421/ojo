import { backgroundJobQueue } from './BackgroundJobQueue';
import { PersonProfile } from '../models/PersonProfile';
import { JobPriority } from '../models/BackgroundJob';
import logger from '../utils/logger';
import cron from 'node-cron';

/**
 * Data refresh scheduler for managing automatic background updates
 * Requirements: 6.3, 7.4
 */
export class DataRefreshScheduler {
  private isRunning = false;
  private scheduledTasks: Map<string, cron.ScheduledTask> = new Map();

  constructor() {
    this.setupScheduledTasks();
  }

  /**
   * Setup scheduled tasks for automatic data refresh
   */
  private setupScheduledTasks(): void {
    // Schedule popular profile updates every 6 hours
    const popularProfilesTask = cron.schedule('0 */6 * * *', async () => {
      await this.schedulePopularProfileUpdates();
    }, {
      scheduled: false,
      name: 'popular-profiles-update'
    });

    // Schedule cache expiry check every hour
    const cacheExpiryTask = cron.schedule('0 * * * *', async () => {
      await this.scheduleExpiredCacheRefresh();
    }, {
      scheduled: false,
      name: 'cache-expiry-check'
    });

    // Schedule cleanup of old jobs daily at 2 AM
    const cleanupTask = cron.schedule('0 2 * * *', async () => {
      await this.cleanupOldJobs();
    }, {
      scheduled: false,
      name: 'job-cleanup'
    });

    this.scheduledTasks.set('popular-profiles', popularProfilesTask);
    this.scheduledTasks.set('cache-expiry', cacheExpiryTask);
    this.scheduledTasks.set('cleanup', cleanupTask);

    logger.info('Data refresh scheduler tasks configured');
  }

  /**
   * Start the scheduler
   */
  start(): void {
    if (this.isRunning) {
      logger.warn('Data refresh scheduler is already running');
      return;
    }

    this.scheduledTasks.forEach((task, name) => {
      task.start();
      logger.info(`Started scheduled task: ${name}`);
    });

    this.isRunning = true;
    logger.info('Data refresh scheduler started');
  }

  /**
   * Stop the scheduler
   */
  stop(): void {
    if (!this.isRunning) {
      logger.warn('Data refresh scheduler is not running');
      return;
    }

    this.scheduledTasks.forEach((task, name) => {
      task.stop();
      logger.info(`Stopped scheduled task: ${name}`);
    });

    this.isRunning = false;
    logger.info('Data refresh scheduler stopped');
  }

  /**
   * Schedule popular profile updates
   */
  private async schedulePopularProfileUpdates(): Promise<void> {
    try {
      logger.info('Starting popular profile updates scheduling');
      const jobIds = await backgroundJobQueue.schedulePopularProfileUpdates();
      logger.info(`Scheduled ${jobIds.length} popular profile update jobs`);
    } catch (error) {
      logger.error('Failed to schedule popular profile updates:', undefined, error);
    }
  }

  /**
   * Schedule refresh for profiles with expired cache
   * Requirements: 6.3
   */
  private async scheduleExpiredCacheRefresh(): Promise<void> {
    try {
      logger.info('Checking for expired cache entries');
      
      const expiredProfiles = await PersonProfile.find({
        cacheExpiry: { $lt: new Date() }
      }).select('_id name lastFetched').limit(50); // Limit to prevent overwhelming the queue

      let scheduledCount = 0;
      for (const profile of expiredProfiles) {
        try {
          await backgroundJobQueue.scheduleDataRefresh(
            profile._id.toString(),
            profile.name,
            JobPriority.MEDIUM,
            new Date(Date.now() + Math.random() * 300000) // Spread over next 5 minutes
          );
          scheduledCount++;
        } catch (error) {
          logger.error(`Failed to schedule refresh for profile ${profile._id}:`, undefined, error);
        }
      }

      logger.info(`Scheduled ${scheduledCount} cache refresh jobs for expired profiles`);
    } catch (error) {
      logger.error('Failed to schedule expired cache refresh:', undefined, error);
    }
  }

  /**
   * Schedule incremental update for specific profile fields
   * Requirements: 6.3
   */
  async scheduleIncrementalUpdate(
    personId: string,
    personName: string,
    fields: string[],
    priority: JobPriority = JobPriority.HIGH
  ): Promise<string> {
    try {
      const jobId = await backgroundJobQueue.scheduleIncrementalUpdate(
        personId,
        personName,
        fields,
        priority
      );
      
      logger.info(`Scheduled incremental update for ${personName} (${fields.join(', ')})`);
      return jobId;
    } catch (error) {
      logger.error(`Failed to schedule incremental update for ${personName}:`, undefined, error);
      throw error;
    }
  }

  /**
   * Schedule immediate refresh for a specific profile
   */
  async scheduleImmediateRefresh(
    personId: string,
    personName: string,
    priority: JobPriority = JobPriority.HIGH
  ): Promise<string> {
    try {
      const jobId = await backgroundJobQueue.scheduleDataRefresh(
        personId,
        personName,
        priority,
        new Date() // Schedule immediately
      );
      
      logger.info(`Scheduled immediate refresh for ${personName}`);
      return jobId;
    } catch (error) {
      logger.error(`Failed to schedule immediate refresh for ${personName}:`, undefined, error);
      throw error;
    }
  }

  /**
   * Schedule refresh based on profile popularity and age
   * Requirements: 6.3
   */
  async scheduleSmartRefresh(personId: string): Promise<string | null> {
    try {
      const profile = await PersonProfile.findById(personId);
      if (!profile) {
        throw new Error(`Profile not found: ${personId}`);
      }

      const now = new Date();
      const lastFetched = profile.lastFetched || new Date(0);
      const hoursSinceLastFetch = (now.getTime() - lastFetched.getTime()) / (1000 * 60 * 60);

      // Determine priority and scheduling based on profile characteristics
      let priority = JobPriority.MEDIUM;
      let scheduledFor = new Date();

      // High priority for profiles not updated in 24+ hours
      if (hoursSinceLastFetch > 24) {
        priority = JobPriority.HIGH;
      }
      // Low priority for recently updated profiles
      else if (hoursSinceLastFetch < 6) {
        priority = JobPriority.LOW;
        scheduledFor = new Date(Date.now() + 60 * 60 * 1000); // Schedule in 1 hour
      }

      const jobId = await backgroundJobQueue.scheduleDataRefresh(
        personId,
        profile.name,
        priority,
        scheduledFor
      );

      logger.info(`Scheduled smart refresh for ${profile.name} (priority: ${priority})`);
      return jobId;
    } catch (error) {
      logger.error(`Failed to schedule smart refresh for ${personId}:`, undefined, error);
      return null;
    }
  }

  /**
   * Clean up old background jobs
   */
  private async cleanupOldJobs(): Promise<void> {
    try {
      logger.info('Starting background job cleanup');
      const deletedCount = await backgroundJobQueue.cleanupOldJobs(7); // Clean jobs older than 7 days
      logger.info(`Cleaned up ${deletedCount} old background jobs`);
    } catch (error) {
      logger.error('Failed to cleanup old jobs:', undefined, error);
    }
  }

  /**
   * Get scheduler status and statistics
   */
  getStatus(): {
    isRunning: boolean;
    scheduledTasks: string[];
    queueStats?: any;
  } {
    return {
      isRunning: this.isRunning,
      scheduledTasks: Array.from(this.scheduledTasks.keys())
    };
  }

  /**
   * Get detailed queue statistics
   */
  async getDetailedStatus(): Promise<{
    isRunning: boolean;
    scheduledTasks: string[];
    queueStats: any;
  }> {
    const queueStats = await backgroundJobQueue.getQueueStats();
    
    return {
      isRunning: this.isRunning,
      scheduledTasks: Array.from(this.scheduledTasks.keys()),
      queueStats
    };
  }

  /**
   * Manually trigger popular profile updates (for testing/admin use)
   */
  async triggerPopularProfileUpdates(): Promise<string[]> {
    logger.info('Manually triggering popular profile updates');
    return await backgroundJobQueue.schedulePopularProfileUpdates();
  }

  /**
   * Manually trigger expired cache refresh (for testing/admin use)
   */
  async triggerExpiredCacheRefresh(): Promise<void> {
    logger.info('Manually triggering expired cache refresh');
    await this.scheduleExpiredCacheRefresh();
  }
}

// Export singleton instance
export const dataRefreshScheduler = new DataRefreshScheduler();