import { DataRefreshScheduler } from '../services/DataRefreshScheduler';
import { backgroundJobQueue } from '../services/BackgroundJobQueue';
import { PersonProfile } from '../models/PersonProfile';
import { JobPriority } from '../models/BackgroundJob';
import database from '../config/database';

// Mock the background job queue
jest.mock('../services/BackgroundJobQueue', () => ({
  backgroundJobQueue: {
    scheduleDataRefresh: jest.fn(),
    scheduleIncrementalUpdate: jest.fn(),
    schedulePopularProfileUpdates: jest.fn(),
    cleanupOldJobs: jest.fn(),
    getQueueStats: jest.fn()
  }
}));

// Mock node-cron
jest.mock('node-cron', () => ({
  schedule: jest.fn(() => ({
    start: jest.fn(),
    stop: jest.fn()
  }))
}));

describe('DataRefreshScheduler', () => {
  let scheduler: DataRefreshScheduler;

  beforeAll(async () => {
    await database.connect({ useTestDatabase: true });
  });

  afterAll(async () => {
    await database.disconnect();
  });

  beforeEach(() => {
    // Reset all mocks
    jest.clearAllMocks();
    
    // Create a new scheduler instance
    scheduler = new DataRefreshScheduler();
  });

  afterEach(() => {
    if (scheduler) {
      scheduler.stop();
    }
  });

  describe('constructor and setup', () => {
    it('should initialize with scheduled tasks configured', () => {
      const status = scheduler.getStatus();
      
      expect(status.scheduledTasks).toContain('popular-profiles');
      expect(status.scheduledTasks).toContain('cache-expiry');
      expect(status.scheduledTasks).toContain('cleanup');
      expect(status.isRunning).toBe(false);
    });
  });

  describe('start and stop', () => {
    it('should start scheduler successfully', () => {
      scheduler.start();
      
      const status = scheduler.getStatus();
      expect(status.isRunning).toBe(true);
    });

    it('should stop scheduler successfully', () => {
      scheduler.start();
      scheduler.stop();
      
      const status = scheduler.getStatus();
      expect(status.isRunning).toBe(false);
    });

    it('should not start if already running', () => {
      scheduler.start();
      
      // Try to start again
      scheduler.start();
      
      const status = scheduler.getStatus();
      expect(status.isRunning).toBe(true);
    });

    it('should not stop if not running', () => {
      // Try to stop when not running
      scheduler.stop();
      
      const status = scheduler.getStatus();
      expect(status.isRunning).toBe(false);
    });
  });

  describe('scheduleIncrementalUpdate', () => {
    it('should schedule incremental update successfully', async () => {
      const personId = 'test-person-id';
      const personName = 'Test Person';
      const fields = ['education', 'career'];
      const mockJobId = 'mock-job-id';

      (backgroundJobQueue.scheduleIncrementalUpdate as jest.Mock).mockResolvedValue(mockJobId);

      const result = await scheduler.scheduleIncrementalUpdate(
        personId,
        personName,
        fields,
        JobPriority.HIGH
      );

      expect(result).toBe(mockJobId);
      expect(backgroundJobQueue.scheduleIncrementalUpdate).toHaveBeenCalledWith(
        personId,
        personName,
        fields,
        JobPriority.HIGH
      );
    });

    it('should handle incremental update scheduling failure', async () => {
      const personId = 'test-person-id';
      const personName = 'Test Person';
      const fields = ['education'];

      (backgroundJobQueue.scheduleIncrementalUpdate as jest.Mock).mockRejectedValue(
        new Error('Scheduling failed')
      );

      await expect(
        scheduler.scheduleIncrementalUpdate(personId, personName, fields)
      ).rejects.toThrow('Scheduling failed');
    });
  });

  describe('scheduleImmediateRefresh', () => {
    it('should schedule immediate refresh successfully', async () => {
      const personId = 'test-person-id';
      const personName = 'Test Person';
      const mockJobId = 'mock-job-id';

      (backgroundJobQueue.scheduleDataRefresh as jest.Mock).mockResolvedValue(mockJobId);

      const result = await scheduler.scheduleImmediateRefresh(
        personId,
        personName,
        JobPriority.HIGH
      );

      expect(result).toBe(mockJobId);
      expect(backgroundJobQueue.scheduleDataRefresh).toHaveBeenCalledWith(
        personId,
        personName,
        JobPriority.HIGH,
        expect.any(Date)
      );
    });
  });

  describe('scheduleSmartRefresh', () => {
    beforeEach(() => {
      // Mock PersonProfile.findById
      PersonProfile.findById = jest.fn();
    });

    it('should schedule high priority refresh for old profiles', async () => {
      const personId = 'test-person-id';
      const mockProfile = {
        _id: personId,
        name: 'Test Person',
        lastFetched: new Date(Date.now() - 25 * 60 * 60 * 1000) // 25 hours ago
      };
      const mockJobId = 'mock-job-id';

      (PersonProfile.findById as jest.Mock).mockResolvedValue(mockProfile);
      (backgroundJobQueue.scheduleDataRefresh as jest.Mock).mockResolvedValue(mockJobId);

      const result = await scheduler.scheduleSmartRefresh(personId);

      expect(result).toBe(mockJobId);
      expect(backgroundJobQueue.scheduleDataRefresh).toHaveBeenCalledWith(
        personId,
        mockProfile.name,
        JobPriority.HIGH,
        expect.any(Date)
      );
    });

    it('should schedule low priority refresh for recent profiles', async () => {
      const personId = 'test-person-id';
      const mockProfile = {
        _id: personId,
        name: 'Test Person',
        lastFetched: new Date(Date.now() - 2 * 60 * 60 * 1000) // 2 hours ago
      };
      const mockJobId = 'mock-job-id';

      (PersonProfile.findById as jest.Mock).mockResolvedValue(mockProfile);
      (backgroundJobQueue.scheduleDataRefresh as jest.Mock).mockResolvedValue(mockJobId);

      const result = await scheduler.scheduleSmartRefresh(personId);

      expect(result).toBe(mockJobId);
      expect(backgroundJobQueue.scheduleDataRefresh).toHaveBeenCalledWith(
        personId,
        mockProfile.name,
        JobPriority.LOW,
        expect.any(Date)
      );
    });

    it('should return null for non-existent profile', async () => {
      const personId = 'non-existent-id';

      (PersonProfile.findById as jest.Mock).mockResolvedValue(null);

      const result = await scheduler.scheduleSmartRefresh(personId);

      expect(result).toBeNull();
      expect(backgroundJobQueue.scheduleDataRefresh).not.toHaveBeenCalled();
    });

    it('should handle errors gracefully', async () => {
      const personId = 'test-person-id';

      (PersonProfile.findById as jest.Mock).mockRejectedValue(new Error('Database error'));

      const result = await scheduler.scheduleSmartRefresh(personId);

      expect(result).toBeNull();
    });
  });

  describe('manual triggers', () => {
    it('should trigger popular profile updates manually', async () => {
      const mockJobIds = ['job1', 'job2', 'job3'];

      (backgroundJobQueue.schedulePopularProfileUpdates as jest.Mock).mockResolvedValue(mockJobIds);

      const result = await scheduler.triggerPopularProfileUpdates();

      expect(result).toEqual(mockJobIds);
      expect(backgroundJobQueue.schedulePopularProfileUpdates).toHaveBeenCalled();
    });

    it('should trigger expired cache refresh manually', async () => {
      // Mock PersonProfile.find for expired profiles
      const mockExpiredProfiles = [
        { _id: 'profile1', name: 'Person 1', lastFetched: new Date() },
        { _id: 'profile2', name: 'Person 2', lastFetched: new Date() }
      ];

      PersonProfile.find = jest.fn().mockReturnValue({
        select: jest.fn().mockReturnValue({
          limit: jest.fn().mockResolvedValue(mockExpiredProfiles)
        })
      });

      (backgroundJobQueue.scheduleDataRefresh as jest.Mock).mockResolvedValue('mock-job-id');

      await scheduler.triggerExpiredCacheRefresh();

      expect(backgroundJobQueue.scheduleDataRefresh).toHaveBeenCalledTimes(2);
    });
  });

  describe('getDetailedStatus', () => {
    it('should return detailed status with queue stats', async () => {
      const mockQueueStats = {
        pending: 5,
        processing: 2,
        completed: 10,
        failed: 1,
        retrying: 0
      };

      (backgroundJobQueue.getQueueStats as jest.Mock).mockResolvedValue(mockQueueStats);

      const status = await scheduler.getDetailedStatus();

      expect(status.isRunning).toBe(false);
      expect(status.scheduledTasks).toContain('popular-profiles');
      expect(status.queueStats).toEqual(mockQueueStats);
    });
  });
});