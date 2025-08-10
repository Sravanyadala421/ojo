import { BackgroundJob, IBackgroundJob, JobStatus, JobType, JobPriority } from '../models/BackgroundJob';
import { dataAggregator } from './DataAggregator';
import { PersonProfile } from '../models/PersonProfile';
import logger from '../utils/logger';
import { v4 as uuidv4 } from 'uuid';

/**
 * Job execution result interface
 */
interface JobExecutionResult {
  success: boolean;
  result?: any;
  error?: string;
}

/**
 * Background job queue service for managing data refresh operations
 * Requirements: 6.3, 7.4
 */
export class BackgroundJobQueue {
  private isProcessing = false;
  private processingInterval: NodeJS.Timeout | null = null;
  private readonly processingIntervalMs = 5000; // Process jobs every 5 seconds
  private readonly maxConcurrentJobs = 3;
  private currentlyProcessing = new Set<string>();

  constructor() {
    this.startProcessing();
  }

  /**
   * Schedule a data refresh job for a person
   * Requirements: 6.3
   */
  async scheduleDataRefresh(
    personId: string,
    personName: string,
    priority: JobPriority = JobPriority.MEDIUM,
    scheduledFor: Date = new Date()
  ): Promise<string> {
    const jobId = uuidv4();
    
    try {
      // Check if there's already a pending job for this person
      const existingJob = await BackgroundJob.findOne({
        'data.personId': personId,
        type: JobType.DATA_REFRESH,
        status: { $in: [JobStatus.PENDING, JobStatus.PROCESSING] }
      });

      if (existingJob) {
        logger.info(`Data refresh job already exists for person ${personId}: ${existingJob.jobId}`);
        return existingJob.jobId;
      }

      const job = new BackgroundJob({
        jobId,
        type: JobType.DATA_REFRESH,
        priority,
        status: JobStatus.PENDING,
        data: {
          personId,
          personName,
          lastUpdate: new Date()
        },
        scheduledFor,
        maxAttempts: 3
      });

      await job.save();
      logger.info(`Scheduled data refresh job ${jobId} for person: ${personName} (${personId})`);
      
      return jobId;
    } catch (error) {
      logger.error(`Failed to schedule data refresh job for ${personName}:`, undefined, error);
      throw error;
    }
  }

  /**
   * Schedule an incremental update job for specific fields
   * Requirements: 6.3
   */
  async scheduleIncrementalUpdate(
    personId: string,
    personName: string,
    fields: string[],
    priority: JobPriority = JobPriority.HIGH,
    scheduledFor: Date = new Date()
  ): Promise<string> {
    const jobId = uuidv4();
    
    try {
      const job = new BackgroundJob({
        jobId,
        type: JobType.INCREMENTAL_UPDATE,
        priority,
        status: JobStatus.PENDING,
        data: {
          personId,
          personName,
          incrementalFields: fields,
          lastUpdate: new Date()
        },
        scheduledFor,
        maxAttempts: 2
      });

      await job.save();
      logger.info(`Scheduled incremental update job ${jobId} for person: ${personName} (fields: ${fields.join(', ')})`);
      
      return jobId;
    } catch (error) {
      logger.error(`Failed to schedule incremental update job for ${personName}:`, undefined, error);
      throw error;
    }
  }

  /**
   * Schedule popular profile updates based on search frequency
   * Requirements: 6.3
   */
  async schedulePopularProfileUpdates(): Promise<string[]> {
    try {
      // Get popular profiles from search history (top 20 most searched in last 7 days)
      const popularProfiles = await this.getPopularProfiles();
      const jobIds: string[] = [];

      for (const profile of popularProfiles) {
        const jobId = await this.scheduleDataRefresh(
          profile.personId,
          profile.personName,
          JobPriority.HIGH,
          new Date(Date.now() + Math.random() * 60000) // Spread over next minute
        );
        jobIds.push(jobId);
      }

      logger.info(`Scheduled ${jobIds.length} popular profile update jobs`);
      return jobIds;
    } catch (error) {
      logger.error('Failed to schedule popular profile updates:', undefined, error);
      throw error;
    }
  }

  /**
   * Get popular profiles based on search frequency
   */
  private async getPopularProfiles(): Promise<Array<{ personId: string; personName: string; searchCount: number }>> {
    try {
      // This would typically query SearchHistory model to find most searched profiles
      // For now, we'll return a mock implementation
      const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      
      // In a real implementation, this would be:
      // const popularProfiles = await SearchHistory.aggregate([
      //   { $match: { createdAt: { $gte: sevenDaysAgo } } },
      //   { $group: { _id: '$personId', count: { $sum: 1 }, personName: { $first: '$personName' } } },
      //   { $sort: { count: -1 } },
      //   { $limit: 20 }
      // ]);

      // Mock popular profiles for now
      return [
        { personId: 'popular_1', personName: 'Popular Person 1', searchCount: 50 },
        { personId: 'popular_2', personName: 'Popular Person 2', searchCount: 45 },
        { personId: 'popular_3', personName: 'Popular Person 3', searchCount: 40 }
      ];
    } catch (error) {
      logger.error('Failed to get popular profiles:', undefined, error);
      return [];
    }
  }

  /**
   * Start the job processing loop
   */
  private startProcessing(): void {
    if (this.isProcessing) {
      return;
    }

    this.isProcessing = true;
    this.processingInterval = setInterval(async () => {
      await this.processJobs();
    }, this.processingIntervalMs);

    logger.info('Background job queue processing started');
  }

  /**
   * Stop the job processing loop
   */
  stopProcessing(): void {
    if (this.processingInterval) {
      clearInterval(this.processingInterval);
      this.processingInterval = null;
    }
    this.isProcessing = false;
    logger.info('Background job queue processing stopped');
  }

  /**
   * Process pending jobs
   */
  private async processJobs(): Promise<void> {
    try {
      if (this.currentlyProcessing.size >= this.maxConcurrentJobs) {
        return; // Already at max capacity
      }

      const availableSlots = this.maxConcurrentJobs - this.currentlyProcessing.size;
      
      // Get pending jobs ordered by priority and scheduled time
      const pendingJobs = await BackgroundJob.find({
        status: JobStatus.PENDING,
        scheduledFor: { $lte: new Date() },
        jobId: { $nin: Array.from(this.currentlyProcessing) }
      })
      .sort({ 
        priority: this.getPriorityOrder(),
        scheduledFor: 1 
      })
      .limit(availableSlots);

      // Process each job
      for (const job of pendingJobs) {
        this.processJob(job).catch(error => {
          logger.error(`Error processing job ${job.jobId}:`, undefined, error);
        });
      }
    } catch (error) {
      logger.error('Error in job processing loop:', undefined, error);
    }
  }

  /**
   * Get priority order for sorting
   */
  private getPriorityOrder(): Record<string, number> {
    return {
      [JobPriority.CRITICAL]: 1,
      [JobPriority.HIGH]: 2,
      [JobPriority.MEDIUM]: 3,
      [JobPriority.LOW]: 4
    };
  }

  /**
   * Process a single job
   */
  private async processJob(job: IBackgroundJob): Promise<void> {
    this.currentlyProcessing.add(job.jobId);
    
    try {
      // Update job status to processing
      await BackgroundJob.updateOne(
        { _id: job._id },
        { 
          status: JobStatus.PROCESSING,
          startedAt: new Date(),
          attempts: job.attempts + 1
        }
      );

      logger.info(`Processing job ${job.jobId} (${job.type}) - attempt ${job.attempts + 1}`);

      // Execute the job based on type
      const result = await this.executeJob(job);

      if (result.success) {
        // Mark job as completed
        await BackgroundJob.updateOne(
          { _id: job._id },
          { 
            status: JobStatus.COMPLETED,
            completedAt: new Date(),
            result: result.result
          }
        );
        logger.info(`Job ${job.jobId} completed successfully`);
      } else {
        await this.handleJobFailure(job, result.error || 'Unknown error');
      }
    } catch (error) {
      await this.handleJobFailure(job, error instanceof Error ? error.message : 'Unknown error');
    } finally {
      this.currentlyProcessing.delete(job.jobId);
    }
  }

  /**
   * Execute a job based on its type
   */
  private async executeJob(job: IBackgroundJob): Promise<JobExecutionResult> {
    try {
      switch (job.type) {
        case JobType.DATA_REFRESH:
          return await this.executeDataRefreshJob(job);
        
        case JobType.INCREMENTAL_UPDATE:
          return await this.executeIncrementalUpdateJob(job);
        
        case JobType.POPULAR_PROFILE_UPDATE:
          return await this.executeDataRefreshJob(job); // Same as data refresh
        
        default:
          return {
            success: false,
            error: `Unknown job type: ${job.type}`
          };
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown execution error'
      };
    }
  }

  /**
   * Execute a data refresh job
   */
  private async executeDataRefreshJob(job: IBackgroundJob): Promise<JobExecutionResult> {
    const { personId, personName } = job.data;
    
    try {
      // Refresh person data using DataAggregator
      const refreshedData = await dataAggregator.refreshPersonData(personId, personName);
      
      // Update the person profile in database
      await PersonProfile.findByIdAndUpdate(personId, {
        ...refreshedData,
        lastFetched: new Date(),
        cacheExpiry: new Date(Date.now() + 24 * 60 * 60 * 1000) // 24 hours
      });

      return {
        success: true,
        result: {
          personId,
          personName,
          refreshedAt: new Date(),
          fieldsUpdated: Object.keys(refreshedData)
        }
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Data refresh failed'
      };
    }
  }

  /**
   * Execute an incremental update job
   */
  private async executeIncrementalUpdateJob(job: IBackgroundJob): Promise<JobExecutionResult> {
    const { personId, personName, incrementalFields } = job.data;
    
    try {
      // For incremental updates, we only refresh specific fields
      // This is a simplified implementation - in practice, you'd want to
      // modify DataAggregator to support partial updates
      const refreshedData = await dataAggregator.refreshPersonData(personId, personName);
      
      // Only update the specified fields
      const updateData: any = { lastFetched: new Date() };
      for (const field of incrementalFields) {
        if (refreshedData[field] !== undefined) {
          updateData[field] = refreshedData[field];
        }
      }

      await PersonProfile.findByIdAndUpdate(personId, updateData);

      return {
        success: true,
        result: {
          personId,
          personName,
          refreshedAt: new Date(),
          fieldsUpdated: incrementalFields
        }
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Incremental update failed'
      };
    }
  }

  /**
   * Handle job failure with retry logic
   */
  private async handleJobFailure(job: IBackgroundJob, error: string): Promise<void> {
    const shouldRetry = job.attempts < job.maxAttempts;
    
    if (shouldRetry) {
      // Calculate exponential backoff delay
      const backoffDelay = Math.min(1000 * Math.pow(2, job.attempts), 300000); // Max 5 minutes
      const retryAt = new Date(Date.now() + backoffDelay);
      
      await BackgroundJob.updateOne(
        { _id: job._id },
        { 
          status: JobStatus.RETRYING,
          scheduledFor: retryAt,
          error
        }
      );
      
      logger.warn(`Job ${job.jobId} failed (attempt ${job.attempts}), retrying at ${retryAt}: ${error}`);
    } else {
      await BackgroundJob.updateOne(
        { _id: job._id },
        { 
          status: JobStatus.FAILED,
          failedAt: new Date(),
          error
        }
      );
      
      logger.error(`Job ${job.jobId} failed permanently after ${job.attempts} attempts: ${error}`);
    }
  }

  /**
   * Get job status
   */
  async getJobStatus(jobId: string): Promise<IBackgroundJob | null> {
    return await BackgroundJob.findOne({ jobId });
  }

  /**
   * Get queue statistics
   */
  async getQueueStats(): Promise<{
    pending: number;
    processing: number;
    completed: number;
    failed: number;
    retrying: number;
  }> {
    const stats = await BackgroundJob.aggregate([
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 }
        }
      }
    ]);

    const result = {
      pending: 0,
      processing: 0,
      completed: 0,
      failed: 0,
      retrying: 0
    };

    stats.forEach(stat => {
      if (stat._id in result) {
        result[stat._id as keyof typeof result] = stat.count;
      }
    });

    return result;
  }

  /**
   * Clean up old completed jobs
   */
  async cleanupOldJobs(olderThanDays: number = 7): Promise<number> {
    const cutoffDate = new Date(Date.now() - olderThanDays * 24 * 60 * 60 * 1000);
    
    const result = await BackgroundJob.deleteMany({
      status: { $in: [JobStatus.COMPLETED, JobStatus.FAILED] },
      $or: [
        { completedAt: { $lt: cutoffDate } },
        { failedAt: { $lt: cutoffDate } }
      ]
    });

    logger.info(`Cleaned up ${result.deletedCount} old background jobs`);
    return result.deletedCount;
  }
}

// Export singleton instance
export const backgroundJobQueue = new BackgroundJobQueue();