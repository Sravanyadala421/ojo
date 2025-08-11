import { SearchAnalyticsService } from './SearchAnalyticsService';
import { BackgroundJobQueue } from './BackgroundJobQueue';
import logger from '../utils/logger';
import cron from 'node-cron';

export interface TrendingCalculationConfig {
  enableHourlyCalculation: boolean;
  enableDailyCalculation: boolean;
  enableWeeklyCalculation: boolean;
  autoStartScheduler: boolean;
  retentionDays: number;
}

export class TrendingCalculationService {
  private analyticsService: SearchAnalyticsService;
  private jobQueue: BackgroundJobQueue;
  private config: TrendingCalculationConfig;
  private scheduledTasks: Map<string, any> = new Map();
  private isRunning: boolean = false;

  constructor(config: Partial<TrendingCalculationConfig> = {}) {
    this.analyticsService = new SearchAnalyticsService();
    this.jobQueue = new BackgroundJobQueue();
    
    this.config = {
      enableHourlyCalculation: config.enableHourlyCalculation ?? true,
      enableDailyCalculation: config.enableDailyCalculation ?? true,
      enableWeeklyCalculation: config.enableWeeklyCalculation ?? true,
      autoStartScheduler: config.autoStartScheduler ?? false,
      retentionDays: config.retentionDays ?? 90
    };

    if (this.config.autoStartScheduler) {
      this.startScheduler();
    }
  }

  /**
   * Start the trending calculation scheduler
   * Requirements: 9.3
   */
  startScheduler(): void {
    if (this.isRunning) {
      logger.warn('Trending calculation scheduler is already running');
      return;
    }

    this.isRunning = true;
    logger.info('Starting trending calculation scheduler');

    // Schedule hourly calculations (every hour at minute 5)
    if (this.config.enableHourlyCalculation) {
      const hourlyTask = cron.schedule('5 * * * *', async () => {
        await this.scheduleCalculation('hourly');
      }, { scheduled: false });
      
      this.scheduledTasks.set('hourly', hourlyTask);
      hourlyTask.start();
      logger.info('Hourly trending calculation scheduled');
    }

    // Schedule daily calculations (every day at 1:05 AM)
    if (this.config.enableDailyCalculation) {
      const dailyTask = cron.schedule('5 1 * * *', async () => {
        await this.scheduleCalculation('daily');
      }, { scheduled: false });
      
      this.scheduledTasks.set('daily', dailyTask);
      dailyTask.start();
      logger.info('Daily trending calculation scheduled');
    }

    // Schedule weekly calculations (every Monday at 2:05 AM)
    if (this.config.enableWeeklyCalculation) {
      const weeklyTask = cron.schedule('5 2 * * 1', async () => {
        await this.scheduleCalculation('weekly');
      }, { scheduled: false });
      
      this.scheduledTasks.set('weekly', weeklyTask);
      weeklyTask.start();
      logger.info('Weekly trending calculation scheduled');
    }

    // Schedule cleanup (every day at 3:00 AM)
    const cleanupTask = cron.schedule('0 3 * * *', async () => {
      await this.scheduleCleanup();
    }, { scheduled: false });
    
    this.scheduledTasks.set('cleanup', cleanupTask);
    cleanupTask.start();
    logger.info('Analytics cleanup scheduled');

    logger.info('Trending calculation scheduler started successfully');
  }

  /**
   * Stop the trending calculation scheduler
   */
  stopScheduler(): void {
    if (!this.isRunning) {
      logger.warn('Trending calculation scheduler is not running');
      return;
    }

    logger.info('Stopping trending calculation scheduler');

    // Stop all scheduled tasks
    for (const [name, task] of this.scheduledTasks) {
      if (task && typeof task.stop === 'function') {
        task.stop();
        logger.info(`Stopped ${name} calculation task`);
      }
    }

    this.scheduledTasks.clear();
    this.isRunning = false;

    logger.info('Trending calculation scheduler stopped');
  }

  /**
   * Manually trigger trending calculation for a specific period
   * Requirements: 9.3
   */
  async calculateTrending(period: 'hourly' | 'daily' | 'weekly'): Promise<void> {
    try {
      logger.info(`Starting manual trending calculation for ${period} period`);
      
      const startTime = Date.now();
      await this.analyticsService.calculateTrendingSearches(period);
      const duration = Date.now() - startTime;
      
      logger.info(`Trending calculation completed for ${period} period in ${duration}ms`);
    } catch (error) {
      logger.error(`Error in manual trending calculation for ${period}:`, error);
      throw error;
    }
  }

  /**
   * Schedule trending calculation as a background job
   * Requirements: 9.3
   */
  private async scheduleCalculation(period: 'hourly' | 'daily' | 'weekly'): Promise<void> {
    try {
      const jobData = {
        type: 'trending_calculation',
        period,
        scheduledAt: new Date(),
        priority: this.getJobPriority(period)
      };

      await this.jobQueue.addJob(
        `trending_calculation_${period}`,
        jobData,
        {
          priority: jobData.priority,
          attempts: 3,
          backoff: {
            type: 'exponential',
            delay: 5000
          }
        }
      );

      logger.info(`Trending calculation job scheduled for ${period} period`);
    } catch (error) {
      logger.error(`Error scheduling trending calculation for ${period}:`, error);
    }
  }

  /**
   * Schedule cleanup as a background job
   */
  private async scheduleCleanup(): Promise<void> {
    try {
      const jobData = {
        type: 'analytics_cleanup',
        retentionDays: this.config.retentionDays,
        scheduledAt: new Date()
      };

      await this.jobQueue.addJob(
        'analytics_cleanup',
        jobData,
        {
          priority: 1, // Low priority
          attempts: 2,
          backoff: {
            type: 'fixed',
            delay: 10000
          }
        }
      );

      logger.info('Analytics cleanup job scheduled');
    } catch (error) {
      logger.error('Error scheduling analytics cleanup:', error);
    }
  }

  /**
   * Process trending calculation job
   * Requirements: 9.3
   */
  async processTrendingCalculationJob(jobData: any): Promise<void> {
    try {
      const { period } = jobData;
      
      if (!['hourly', 'daily', 'weekly'].includes(period)) {
        throw new Error(`Invalid period: ${period}`);
      }

      logger.info(`Processing trending calculation job for ${period} period`);
      
      const startTime = Date.now();
      await this.analyticsService.calculateTrendingSearches(period);
      const duration = Date.now() - startTime;
      
      logger.info(`Trending calculation job completed for ${period} period in ${duration}ms`);
    } catch (error) {
      logger.error(`Error processing trending calculation job:`, error);
      throw error;
    }
  }

  /**
   * Process analytics cleanup job
   */
  async processCleanupJob(jobData: any): Promise<void> {
    try {
      const { retentionDays } = jobData;
      
      logger.info(`Processing analytics cleanup job with ${retentionDays} days retention`);
      
      const startTime = Date.now();
      await this.analyticsService.cleanupOldData(retentionDays);
      const duration = Date.now() - startTime;
      
      logger.info(`Analytics cleanup job completed in ${duration}ms`);
    } catch (error) {
      logger.error('Error processing analytics cleanup job:', error);
      throw error;
    }
  }

  /**
   * Get current scheduler status
   */
  getSchedulerStatus(): {
    isRunning: boolean;
    config: TrendingCalculationConfig;
    scheduledTasks: string[];
    nextRuns: { [key: string]: string | null };
  } {
    const nextRuns: { [key: string]: string | null } = {};
    
    for (const [name, task] of this.scheduledTasks) {
      if (task && typeof task.getStatus === 'function') {
        const status = task.getStatus();
        nextRuns[name] = status.nextDate ? status.nextDate.toISOString() : null;
      } else {
        nextRuns[name] = null;
      }
    }

    return {
      isRunning: this.isRunning,
      config: this.config,
      scheduledTasks: Array.from(this.scheduledTasks.keys()),
      nextRuns
    };
  }

  /**
   * Update scheduler configuration
   */
  updateConfig(newConfig: Partial<TrendingCalculationConfig>): void {
    const oldConfig = { ...this.config };
    this.config = { ...this.config, ...newConfig };
    
    logger.info('Trending calculation config updated', { oldConfig, newConfig: this.config });

    // Restart scheduler if it was running and configuration changed
    if (this.isRunning) {
      this.stopScheduler();
      this.startScheduler();
    }
  }

  /**
   * Get trending calculation statistics
   */
  async getCalculationStats(days: number = 7): Promise<{
    totalCalculations: number;
    successfulCalculations: number;
    failedCalculations: number;
    avgCalculationTime: number;
    lastCalculations: { [key: string]: Date | null };
  }> {
    try {
      // This would typically query job history from the job queue
      // For now, return basic stats
      const stats = {
        totalCalculations: 0,
        successfulCalculations: 0,
        failedCalculations: 0,
        avgCalculationTime: 0,
        lastCalculations: {
          hourly: null as Date | null,
          daily: null as Date | null,
          weekly: null as Date | null
        }
      };

      // In a real implementation, you would query the job queue history
      // and calculate these statistics from completed jobs

      return stats;
    } catch (error) {
      logger.error('Error getting calculation stats:', error);
      throw error;
    }
  }

  /**
   * Force recalculation of all trending periods
   */
  async forceRecalculateAll(): Promise<void> {
    try {
      logger.info('Starting force recalculation of all trending periods');
      
      const periods: ('hourly' | 'daily' | 'weekly')[] = [];
      
      if (this.config.enableHourlyCalculation) periods.push('hourly');
      if (this.config.enableDailyCalculation) periods.push('daily');
      if (this.config.enableWeeklyCalculation) periods.push('weekly');

      for (const period of periods) {
        try {
          await this.calculateTrending(period);
          logger.info(`Force recalculation completed for ${period} period`);
        } catch (error) {
          logger.error(`Force recalculation failed for ${period} period:`, error);
        }
      }

      logger.info('Force recalculation of all trending periods completed');
    } catch (error) {
      logger.error('Error in force recalculation:', error);
      throw error;
    }
  }

  /**
   * Private helper methods
   */

  private getJobPriority(period: 'hourly' | 'daily' | 'weekly'): number {
    switch (period) {
      case 'hourly': return 5; // Medium priority
      case 'daily': return 7;  // High priority
      case 'weekly': return 3; // Lower priority
      default: return 5;
    }
  }
}

// Export singleton instance
export const trendingCalculationService = new TrendingCalculationService({
  autoStartScheduler: process.env.NODE_ENV === 'production'
});