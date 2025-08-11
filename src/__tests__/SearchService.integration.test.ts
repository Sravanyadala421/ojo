/**
 * Integration tests for SearchService getPersonDetails enhanced functionality
 * Tests the cache-first strategy, partial loading, and freshness checking
 */

import { SearchService } from '../services/SearchService';

// Mock the external dependencies
jest.mock('../models/PersonProfile');
jest.mock('../models/SearchHistory');
jest.mock('../services/CacheManager');
jest.mock('../utils/logger');

// Mock background job services
jest.mock('../services/BackgroundJobQueue', () => ({
  backgroundJobQueue: {
    scheduleDataRefresh: jest.fn().mockResolvedValue('job-123')
  }
}));

jest.mock('../models/BackgroundJob', () => ({
  JobPriority: {
    LOW: 'low',
    MEDIUM: 'medium',
    HIGH: 'high',
    CRITICAL: 'critical'
  }
}));

describe('SearchService - getPersonDetails Integration', () => {
  let searchService: SearchService;

  beforeEach(() => {
    jest.clearAllMocks();
    searchService = new SearchService();
  });

  describe('Enhanced getPersonDetails Implementation', () => {
    it('should have the enhanced getPersonDetails method with correct signature', () => {
      expect(typeof searchService.getPersonDetails).toBe('function');
      
      // Test that the method accepts the new options parameter
      const methodString = searchService.getPersonDetails.toString();
      expect(methodString).toContain('options');
    });

    it('should handle partial data extraction correctly', () => {
      const mockPerson = {
        _id: 'person1',
        personId: 'john-doe-123',
        biographical: {
          fullName: 'John Doe',
          occupation: 'Software Engineer',
          nationality: 'American'
        },
        education: [
          {
            institution: 'MIT',
            degree: 'BS Computer Science'
          }
        ],
        career: [
          {
            company: 'Tech Corp',
            position: 'Senior Developer'
          }
        ],
        achievements: [
          {
            title: 'Best Developer Award',
            type: 'award'
          }
        ],
        isActive: true,
        isPublic: true,
        updatedAt: new Date()
      };

      // Test the private method through reflection (for testing purposes)
      const extractPartialData = (searchService as any).extractPartialData;
      const result = extractPartialData(mockPerson, ['biographical', 'education']);

      expect(result.biographical).toEqual(mockPerson.biographical);
      expect(result.education).toEqual(mockPerson.education);
      expect(result.career).toBeUndefined();
      expect(result.achievements).toBeUndefined();
      expect(result.personId).toBe(mockPerson.personId);
    });

    it('should calculate data completeness correctly', () => {
      const mockPerson = {
        biographical: {
          fullName: 'John Doe',
          occupation: 'Software Engineer',
          nationality: 'American',
          birthDate: new Date('1990-01-01')
        },
        education: [
          { institution: 'MIT', degree: 'BS' },
          { institution: 'Stanford', degree: 'MS' }
        ],
        career: [
          { company: 'Tech Corp', position: 'Developer' }
        ],
        achievements: [
          { title: 'Award 1', type: 'award' },
          { title: 'Award 2', type: 'patent' }
        ]
      };

      // Test the private method through reflection
      const calculateDataCompleteness = (searchService as any).calculateDataCompleteness;
      const completeness = calculateDataCompleteness(mockPerson);

      expect(completeness).toBeGreaterThan(0.8); // Should be high completeness
      expect(completeness).toBeLessThanOrEqual(1.0);
    });

    it('should determine freshness correctly based on age', () => {
      const freshPerson = {
        updatedAt: new Date(Date.now() - 2 * 60 * 60 * 1000), // 2 hours ago
        popularityScore: 500,
        biographical: { fullName: 'John Doe' },
        education: [{ institution: 'MIT' }],
        career: [{ company: 'Tech Corp' }],
        achievements: [{ title: 'Award' }]
      };

      const stalePerson = {
        updatedAt: new Date(Date.now() - 25 * 60 * 60 * 1000), // 25 hours ago
        popularityScore: 500,
        biographical: { fullName: 'Jane Doe' },
        education: [{ institution: 'MIT' }],
        career: [{ company: 'Tech Corp' }],
        achievements: [{ title: 'Award' }]
      };

      // Test the private method through reflection
      const checkDataFreshness = (searchService as any).checkDataFreshness;
      
      const freshResult = checkDataFreshness(freshPerson);
      const staleResult = checkDataFreshness(stalePerson);

      expect(freshResult.isFresh).toBe(true);
      expect(freshResult.staleness).toBe('fresh');
      
      expect(staleResult.isFresh).toBe(false);
      expect(staleResult.staleness).toBe('stale');
      expect(staleResult.recommendedAction).toBe('background_refresh');
    });

    it('should build field projection correctly', () => {
      const fields = ['biographical', 'education', 'career.company'];
      
      // Test the private method through reflection
      const buildFieldProjection = (searchService as any).buildFieldProjection;
      const projection = buildFieldProjection(fields);

      expect(projection).toContain('personId');
      expect(projection).toContain('biographical.fullName');
      expect(projection).toContain('biographical');
      expect(projection).toContain('education');
      expect(projection).toContain('career.company');
      expect(projection).toContain('isActive');
      expect(projection).toContain('isPublic');
      expect(projection).toContain('updatedAt');
    });

    it('should handle high popularity profiles with different freshness thresholds', () => {
      const highPopularityPerson = {
        updatedAt: new Date(Date.now() - 13 * 60 * 60 * 1000), // 13 hours ago
        popularityScore: 900, // High popularity
        biographical: { fullName: 'Celebrity' },
        education: [{ institution: 'Harvard' }],
        career: [{ company: 'Famous Corp' }],
        achievements: [{ title: 'Famous Award' }]
      };

      const lowPopularityPerson = {
        updatedAt: new Date(Date.now() - 13 * 60 * 60 * 1000), // 13 hours ago
        popularityScore: 200, // Low popularity
        biographical: { fullName: 'Regular Person' },
        education: [{ institution: 'Local College' }],
        career: [{ company: 'Small Corp' }],
        achievements: [{ title: 'Local Award' }]
      };

      // Test the private method through reflection
      const checkDataFreshness = (searchService as any).checkDataFreshness;
      
      const highPopResult = checkDataFreshness(highPopularityPerson);
      const lowPopResult = checkDataFreshness(lowPopularityPerson);

      // High popularity should trigger refresh due to popularity requirement
      expect(highPopResult.reasons).toContain(expect.stringContaining('popularity'));
      expect(highPopResult.recommendedAction).toBe('background_refresh');
      
      // Low popularity might not trigger refresh for same age
      expect(lowPopResult.reasons.length).toBeLessThanOrEqual(highPopResult.reasons.length);
    });
  });

  describe('Error Handling', () => {
    it('should handle missing person gracefully', async () => {
      // Mock cache miss and database miss
      const mockCacheManager = {
        get: jest.fn().mockResolvedValue(null),
        set: jest.fn().mockResolvedValue(true)
      };
      
      (searchService as any).cacheManager = mockCacheManager;

      // Mock PersonProfile.findOne to return null
      const mockPersonProfile = require('../models/PersonProfile').PersonProfile;
      mockPersonProfile.findOne = jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue(null)
      });

      const result = await searchService.getPersonDetails('non-existent');
      expect(result).toBeNull();
    });

    it('should handle cache errors gracefully', async () => {
      // Mock cache error
      const mockCacheManager = {
        get: jest.fn().mockRejectedValue(new Error('Cache error')),
        set: jest.fn().mockResolvedValue(true)
      };
      
      (searchService as any).cacheManager = mockCacheManager;

      // Mock PersonProfile.findOne to return data
      const mockPersonProfile = require('../models/PersonProfile').PersonProfile;
      const mockPerson = {
        personId: 'john-doe-123',
        biographical: { fullName: 'John Doe' },
        isActive: true,
        isPublic: true,
        updatedAt: new Date(),
        toObject: jest.fn().mockReturnThis()
      };
      
      mockPersonProfile.findOne = jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue(mockPerson)
      });

      const result = await searchService.getPersonDetails('john-doe-123');
      expect(result).toEqual(mockPerson);
    });
  });
});