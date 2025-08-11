import { TrendingCalculationService } from '../services/TrendingCalculationService';
import { SearchAnalyticsService } from '../services/SearchAnalyticsService';
import { BackgroundJobQueue } from '../services/BackgroundJobQueue';

// Mock dependencies
jest.mock('../services/SearchAnalyticsService');
jest.mock('../services/BackgroundJobQueue');
jest.mock('../utils/logger');
jest.mock('node-cron');

describe('TrendingCalculationService', () => {
  let service: TrendingCalculationService;
  let mockAnalyticsService: jest.Mocked<SearchAnalyticsService>;
  let mockJobQueue: jest.Mocked<BackgroundJobQueue>;

  beforeEach(() => {
    jest.clearAllMocks();
    
    // Create service with auto-start disabled
    service = new TrendingCalculationService({
      autoStartScheduler: false,
      enableHourlyCalculation: true,
      enableDailyCalculation: true,
      enableWeeklyCalculation: true,
      retentionDays: 90
    });

    mockAnalyticsService = new SearchAnalyticsService() as jest.Mocked<SearchAnalyticsService>;
    mockJobQueue = new BackgroundJobQueue() as jest.Mocked<BackgroundJobQueue>;
    
    (service as any).analyticsService = mockAnalyticsService;
    (service as any).jobQueue = mockJobQueue;
  });

  describe('constructor', () => {
    it('should initialize with default configuration', () => {
      const defaultService = new TrendingCalculationService();
      const status = defaultService.getSchedulerStatus();
      
      expect(status.config).toEqual({
        enableHourlyCalculation: true,
        enableDailyCalculation: true,
        enableWeeklyCalculation: true,
        autoStartScheduler: false,
        retentionDays: 90
      });
    });

    it('should initialize with custom configuration', () => {
      const customService = new TrendingCalculationService({
        enableHourlyCalculation: false,
        enableDailyCalculation: true,
        enableWeeklyCalculation: false,
        retentionDays: 30
      });
      
      const status = customService.getSchedulerStatus();
      
      expect(status.config.enableHourlyCalculation).toBe(false);
      expect(status.config.enableWeeklyCalculation).toBe(false);
      expect(status.config.retentionDays).toBe(30);
    });
  });

  describe('calculateTrending', () => {
    it('should calculate trending for specified period', async () => {
      mockAnalyticsService.calculateTrendingSearches.mockResolvedValue();

      await service.calculateTrending('daily');

      expect(mockAnalyticsService.calculateTrendingSearches).toHaveBeenCalledWith('daily');
    });

    it('should handle calculation errors', async () => {
      const error = new Error('Calculation failed');
      mockAnalyticsService.calculateTrendingSearches.mockRejectedValue(error);

      await expect(service.calculateTrending('daily')).rejects.toThrow('Calculation failed');
    });
  });

  describe('processTrendingCalculationJob', () => {
    it('should process trending calculation job', async () => {
      mockAnalyticsService.calculateTrendingSearches.mockResolvedValue();

      const jobData = {
        type: 'trending_calculation',
        period: 'daily',
        scheduledAt: new Date()
      };

      await service.processTrendingCalculationJob(jobData);

      expect(mockAnalyticsService.calculateTrendingSearches).toHaveBeenCalledWith('daily');
    });

    it('should reject invalid period in job data', async () => {
      const jobData = {
        type: 'trending_calculation',
        period: 'invalid',
        scheduledAt: new Date()
      };

      await expect(service.processTrendingCalculationJob(jobData))
        .rejects.toThrow('Invalid period: invalid');
    });

    it('should handle job processing errors', async () => {
      const error = new Error('Job processing failed');
      mockAnalyticsService.calculateTrendingSearches.mockRejectedValue(error);

      const jobData = {
        type: 'trending_calculation',
        period: 'daily',
        scheduledAt: new Date()
      };

      await expect(service.processTrendingCalculationJob(jobData))
        .rejects.toThrow('Job processing failed');
    });
  });

  describe('processCleanupJob', () => {
    it('should process cleanup job', async () => {
      mockAnalyticsService.cleanupOldData.mockResolvedValue();

      const jobData = {
        type: 'analytics_cleanup',
        retentionDays: 90,
        scheduledAt: new Date()
      };

      await service.processCleanupJob(jobData);

      expect(mockAnalyticsService.cleanupOldData).toHaveBeenCalledWith(90);
    });

    it('should handle cleanup job errors', async () => {
      const error = new Error('Cleanup failed');
      mockAnalyticsService.cleanupOldData.mockRejectedValue(error);

      const jobData = {
        type: 'analytics_cleanup',
        retentionDays: 90,
        scheduledAt: new Date()
      };

      await expect(service.processCleanupJob(jobData))
        .rejects.toThrow('Cleanup failed');
    });
  });

  describe('getSchedulerStatus', () => {
    it('should return current scheduler status', () => {
      const status = service.getSchedulerStatus();

      expect(status).toEqual({
        isRunning: false,
        config: {
          enableHourlyCalculation: true,
          enableDailyCalculation: true,
          enableWeeklyCalculation: true,
          autoStartScheduler: false,
          retentionDays: 90
        },
        scheduledTasks: [],
        nextRuns: {}
      });
    });
  });

  describe('updateConfig', () => {
    it('should update configuration', () => {
      const newConfig = {
        enableHourlyCalculation: false,
        retentionDays: 30
      };

      service.updateConfig(newConfig);
      const status = service.getSchedulerStatus();

      expect(status.config.enableHourlyCalculation).toBe(false);
      expect(status.config.retentionDays).toBe(30);
      expect(status.config.enableDailyCalculation).toBe(true); // Should remain unchanged
    });
  });

  describe('forceRecalculateAll', () => {
    it('should recalculate all enabled periods', async () => {
      mockAnalyticsService.calculateTrendingSearches.mockResolvedValue();

      await service.forceRecalculateAll();

      expect(mockAnalyticsService.calculateTrendingSearches).toHaveBeenCalledTimes(3);
      expect(mockAnalyticsService.calculateTrendingSearches).toHaveBeenCalledWith('hourly');
      expect(mockAnalyticsService.calculateTrendingSearches).toHaveBeenCalledWith('daily');
      expect(mockAnalyticsService.calculateTrendingSearches).toHaveBeenCalledWith('weekly');
    });

    it('should continue with other periods if one fails', async () => {
      mockAnalyticsService.calculateTrendingSearches
        .mockResolvedValueOnce() // hourly succeeds
        .mockRejectedValueOnce(new Error('Daily failed')) // daily fails
        .mockResolvedValueOnce(); // weekly succeeds

      // Should not throw
      await expect(service.forceRecalculateAll()).resolves.toBeUndefined();

      expect(mockAnalyticsService.calculateTrendingSearches).toHaveBeenCalledTimes(3);
    });

    it('should only recalculate enabled periods', async () => {
      // Update config to disable some periods
      service.updateConfig({
        enableHourlyCalculation: false,
        enableWeeklyCalculation: false
      });

      mockAnalyticsService.calculateTrendingSearches.mockResolvedValue();

      await service.forceRecalculateAll();

      expect(mockAnalyticsService.calculateTrendingSearches).toHaveBeenCalledTimes(1);
      expect(mockAnalyticsService.calculateTrendingSearches).toHaveBeenCalledWith('daily');
    });
  });

  describe('getCalculationStats', () => {
    it('should return calculation statistics', async () => {
      const stats = await service.getCalculationStats(7);

      expect(stats).toEqual({
        totalCalculations: 0,
        successfulCalculations: 0,
        failedCalculations: 0,
        avgCalculationTime: 0,
        lastCalculations: {
          hourly: null,
          daily: null,
          weekly: null
        }
      });
    });
  });

  describe('scheduler lifecycle', () => {
    it('should start and stop scheduler', () => {
      expect(service.getSchedulerStatus().isRunning).toBe(false);

      service.startScheduler();
      expect(service.getSchedulerStatus().isRunning).toBe(true);

      service.stopScheduler();
      expect(service.getSchedulerStatus().isRunning).toBe(false);
    });

    it('should not start scheduler if already running', () => {
      service.startScheduler();
      expect(service.getSchedulerStatus().isRunning).toBe(true);

      // Should not throw or change state
      service.startScheduler();
      expect(service.getSchedulerStatus().isRunning).toBe(true);
    });

    it('should not stop scheduler if not running', () => {
      expect(service.getSchedulerStatus().isRunning).toBe(false);

      // Should not throw
      service.stopScheduler();
      expect(service.getSchedulerStatus().isRunning).toBe(false);
    });
  });
});