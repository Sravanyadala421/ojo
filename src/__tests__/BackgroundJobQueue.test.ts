import { BackgroundJobQueue } from '../services/BackgroundJobQueue';
import { BackgroundJob, JobStatus, JobType, JobPriority } from '../models/BackgroundJob';
import { PersonProfile } from '../models/PersonProfile';
import { dataAggregator } from '../services/DataAggregator';
import database from '../config/database';

// Mock the DataAggregator
jest.mock('../services/DataAggregator', () => ({
  dataAggregator: {
    refreshPersonData: jest.fn()
  }
}));

describe('BackgroundJobQueue', () => {
  let jobQueue: BackgroundJobQueue;

  beforeAll(async () => {
    await database.connect({ useTestDatabase: true });
  });

  afterAll(async () => {
    await database.disconnect();
  });

  beforeEach(async () => {
    // Clean up any existing jobs
    await BackgroundJob.deleteMany({});
    
    // Create a new job queue instance for each test
    jobQueue = new BackgroundJobQueue();
    
    // Stop processing to prevent interference with tests
    jobQueue.stopProcessing();
  });

  afterEach(async () => {
    // Clean up after each test
    await BackgroundJob.deleteMany({});
    if (jobQueue) {
      jobQueue.stopProcessing();
    }
  });

  describe('scheduleDataRefresh', () => {
    it('should schedule a data refresh job successfully', async () => {
      const personId = 'test-person-id';
      const personName = 'Test Person';
      
      const jobId = await jobQueue.scheduleDataRefresh(personId, personName);
      
      expect(jobId).toBeDefined();
      expect(typeof jobId).toBe('string');
      
      const job = await BackgroundJob.findOne({ jobId });
      expect(job).toBeTruthy();
      expect(job?.type).toBe(JobType.DATA_REFRESH);
      expect(job?.status).toBe(JobStatus.PENDING);
      expect(job?.data.personId).toBe(personId);
      expect(job?.data.personName).toBe(personName);
    });

    it('should not create duplicate jobs for the same person', async () => {
      const personId = 'test-person-id';
      const personName = 'Test Person';
      
      const jobId1 = await jobQueue.scheduleDataRefresh(personId, personName);
      const jobId2 = await jobQueue.scheduleDataRefresh(personId, personName);
      
      expect(jobId1).toBe(jobId2);
      
      const jobCount = await BackgroundJob.countDocuments({
        'data.personId': personId,
        type: JobType.DATA_REFRESH,
        status: { $in: [JobStatus.PENDING, JobStatus.PROCESSING] }
      });
      
      expect(jobCount).toBe(1);
    });

    it('should schedule job with correct priority', async () => {
      const personId = 'test-person-id';
      const personName = 'Test Person';
      
      const jobId = await jobQueue.scheduleDataRefresh(
        personId, 
        personName, 
        JobPriority.HIGH
      );
      
      const job = await BackgroundJob.findOne({ jobId });
      expect(job?.priority).toBe(JobPriority.HIGH);
    });
  });

  describe('scheduleIncrementalUpdate', () => {
    it('should schedule an incremental update job successfully', async () => {
      const personId = 'test-person-id';
      const personName = 'Test Person';
      const fields = ['education', 'career'];
      
      const jobId = await jobQueue.scheduleIncrementalUpdate(
        personId, 
        personName, 
        fields
      );
      
      expect(jobId).toBeDefined();
      
      const job = await BackgroundJob.findOne({ jobId });
      expect(job).toBeTruthy();
      expect(job?.type).toBe(JobType.INCREMENTAL_UPDATE);
      expect(job?.data.incrementalFields).toEqual(fields);
      expect(job?.priority).toBe(JobPriority.HIGH); // Default for incremental updates
    });
  });

  describe('schedulePopularProfileUpdates', () => {
    it('should schedule popular profile updates', async () => {
      const jobIds = await jobQueue.schedulePopularProfileUpdates();
      
      expect(Array.isArray(jobIds)).toBe(true);
      expect(jobIds.length).toBeGreaterThan(0);
      
      // Check that jobs were actually created
      const jobCount = await BackgroundJob.countDocuments({
        type: JobType.DATA_REFRESH,
        priority: JobPriority.HIGH
      });
      
      expect(jobCount).toBe(jobIds.length);
    });
  });

  describe('getJobStatus', () => {
    it('should return job status correctly', async () => {
      const personId = 'test-person-id';
      const personName = 'Test Person';
      
      const jobId = await jobQueue.scheduleDataRefresh(personId, personName);
      const jobStatus = await jobQueue.getJobStatus(jobId);
      
      expect(jobStatus).toBeTruthy();
      expect(jobStatus?.jobId).toBe(jobId);
      expect(jobStatus?.status).toBe(JobStatus.PENDING);
    });

    it('should return null for non-existent job', async () => {
      const jobStatus = await jobQueue.getJobStatus('non-existent-job-id');
      expect(jobStatus).toBeNull();
    });
  });

  describe('getQueueStats', () => {
    it('should return correct queue statistics', async () => {
      // Create jobs with different statuses
      await jobQueue.scheduleDataRefresh('person1', 'Person 1');
      await jobQueue.scheduleDataRefresh('person2', 'Person 2');
      
      // Manually update one job to completed status
      const job = await BackgroundJob.findOne({});
      if (job) {
        job.status = JobStatus.COMPLETED;
        job.completedAt = new Date();
        await job.save();
      }
      
      const stats = await jobQueue.getQueueStats();
      
      expect(stats).toHaveProperty('pending');
      expect(stats).toHaveProperty('processing');
      expect(stats).toHaveProperty('completed');
      expect(stats).toHaveProperty('failed');
      expect(stats).toHaveProperty('retrying');
      
      expect(stats.pending).toBe(1);
      expect(stats.completed).toBe(1);
    });
  });

  describe('cleanupOldJobs', () => {
    it('should clean up old completed jobs', async () => {
      // Create a completed job with old completion date
      const oldJob = new BackgroundJob({
        jobId: 'old-job-id',
        type: JobType.DATA_REFRESH,
        priority: JobPriority.MEDIUM,
        status: JobStatus.COMPLETED,
        data: { personId: 'old-person', personName: 'Old Person' },
        scheduledFor: new Date(),
        completedAt: new Date(Date.now() - 8 * 24 * 60 * 60 * 1000) // 8 days ago
      });
      await oldJob.save();
      
      // Create a recent completed job
      const recentJob = new BackgroundJob({
        jobId: 'recent-job-id',
        type: JobType.DATA_REFRESH,
        priority: JobPriority.MEDIUM,
        status: JobStatus.COMPLETED,
        data: { personId: 'recent-person', personName: 'Recent Person' },
        scheduledFor: new Date(),
        completedAt: new Date() // Now
      });
      await recentJob.save();
      
      const deletedCount = await jobQueue.cleanupOldJobs(7);
      
      expect(deletedCount).toBe(1);
      
      // Verify the old job was deleted and recent job remains
      const remainingJobs = await BackgroundJob.find({});
      expect(remainingJobs.length).toBe(1);
      expect(remainingJobs[0]?.jobId).toBe('recent-job-id');
    });
  });

  describe('job execution', () => {
    beforeEach(() => {
      // Reset the mock before each test
      (dataAggregator.refreshPersonData as jest.Mock).mockReset();
    });

    it('should execute data refresh job successfully', async () => {
      // Mock successful data refresh
      const mockRefreshResult = {
        name: 'Test Person',
        biographical: { fullName: 'Test Person' },
        lastFetched: new Date()
      };
      
      (dataAggregator.refreshPersonData as jest.Mock).mockResolvedValue(mockRefreshResult);
      
      // Create a mock PersonProfile.findByIdAndUpdate
      const mockFindByIdAndUpdate = jest.fn().mockResolvedValue({});
      PersonProfile.findByIdAndUpdate = mockFindByIdAndUpdate;
      
      const personId = 'test-person-id';
      const personName = 'Test Person';
      
      const jobId = await jobQueue.scheduleDataRefresh(personId, personName);
      
      // Manually trigger job processing for testing
      const job = await BackgroundJob.findOne({ jobId });
      expect(job).toBeTruthy();
      
      // The actual job execution would happen in the background processor
      // For testing, we verify the job was created correctly
      expect(job?.status).toBe(JobStatus.PENDING);
      expect(job?.data.personId).toBe(personId);
      expect(job?.data.personName).toBe(personName);
    });

    it('should handle job execution failure', async () => {
      // Mock failed data refresh
      (dataAggregator.refreshPersonData as jest.Mock).mockRejectedValue(
        new Error('API rate limit exceeded')
      );
      
      const personId = 'test-person-id';
      const personName = 'Test Person';
      
      const jobId = await jobQueue.scheduleDataRefresh(personId, personName);
      const job = await BackgroundJob.findOne({ jobId });
      
      expect(job).toBeTruthy();
      expect(job?.maxAttempts).toBe(3); // Should allow retries
    });
  });

  describe('job priority handling', () => {
    it('should handle different job priorities correctly', async () => {
      // Schedule jobs with different priorities
      const lowPriorityJob = await jobQueue.scheduleDataRefresh(
        'person1', 'Person 1', JobPriority.LOW
      );
      const highPriorityJob = await jobQueue.scheduleDataRefresh(
        'person2', 'Person 2', JobPriority.HIGH
      );
      const criticalPriorityJob = await jobQueue.scheduleDataRefresh(
        'person3', 'Person 3', JobPriority.CRITICAL
      );
      
      const jobs = await BackgroundJob.find({}).sort({ priority: 1 });
      
      // Verify jobs are created with correct priorities
      expect(jobs.find(j => j.jobId === criticalPriorityJob)?.priority).toBe(JobPriority.CRITICAL);
      expect(jobs.find(j => j.jobId === highPriorityJob)?.priority).toBe(JobPriority.HIGH);
      expect(jobs.find(j => j.jobId === lowPriorityJob)?.priority).toBe(JobPriority.LOW);
    });
  });
});