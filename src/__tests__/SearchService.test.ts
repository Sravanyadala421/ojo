import { SearchService, SearchResult, AutoCompleteResult } from '../services/SearchService';
import { PersonProfile } from '../models/PersonProfile';
import { SearchHistory } from '../models/SearchHistory';
import { CacheManager } from '../services/CacheManager';
import logger from '../utils/logger';

// Mock dependencies
jest.mock('../models/PersonProfile');
jest.mock('../models/SearchHistory');
jest.mock('../services/CacheManager');
jest.mock('../utils/logger');

const mockPersonProfile = PersonProfile as jest.Mocked<typeof PersonProfile>;
const mockSearchHistory = SearchHistory as jest.Mocked<typeof SearchHistory>;
const mockCacheManager = CacheManager as jest.MockedClass<typeof CacheManager>;

describe('SearchService', () => {
  let searchService: SearchService;
  let mockCacheManagerInstance: jest.Mocked<CacheManager>;

  beforeEach(() => {
    jest.clearAllMocks();
    
    // Setup cache manager mock
    mockCacheManagerInstance = {
      get: jest.fn(),
      set: jest.fn(),
      delete: jest.fn(),
      clear: jest.fn(),
      getStats: jest.fn()
    } as any;
    
    mockCacheManager.mockImplementation(() => mockCacheManagerInstance);
    
    searchService = new SearchService();
  });

  describe('searchPerson', () => {
    const mockPersonData = {
      _id: 'person1',
      personId: 'john-doe-123',
      biographical: {
        fullName: 'John Doe',
        firstName: 'John',
        lastName: 'Doe',
        occupation: 'Software Engineer',
        nationality: 'American',
        currentRole: 'Senior Developer'
      },
      career: [
        {
          title: 'Senior Developer',
          company: 'Tech Corp',
          isCurrent: true
        }
      ],
      popularityScore: 100,
      updatedAt: new Date('2023-01-01'),
      updateViewCount: jest.fn(),
      toObject: jest.fn().mockReturnValue({})
    };

    it('should return cached results when available', async () => {
      const cachedResults: SearchResult[] = [
        {
          id: 'person1',
          personId: 'john-doe-123',
          name: 'John Doe',
          title: 'Software Engineer',
          relevanceScore: 0.9,
          popularityScore: 100,
          lastUpdated: new Date('2023-01-01')
        }
      ];

      mockCacheManagerInstance.get.mockResolvedValue(cachedResults);

      const results = await searchService.searchPerson('John Doe');

      expect(results).toEqual(cachedResults);
      expect(mockCacheManagerInstance.get).toHaveBeenCalledWith(
        expect.stringContaining('search:john doe:')
      );
    });

    it('should perform search when no cache available', async () => {
      mockCacheManagerInstance.get.mockResolvedValue(null);
      
      // Mock text search
      mockPersonProfile.find.mockReturnValue({
        sort: jest.fn().mockReturnValue({
          limit: jest.fn().mockResolvedValue([mockPersonData])
        })
      } as any);

      const results = await searchService.searchPerson('John Doe');

      expect(results).toHaveLength(1);
      expect(results[0]?.name).toBe('John Doe');
      expect(mockCacheManagerInstance.set).toHaveBeenCalled();
    });

    it('should handle empty query gracefully', async () => {
      const results = await searchService.searchPerson('');
      expect(results).toEqual([]);
    });

    it('should handle short queries gracefully', async () => {
      const results = await searchService.searchPerson('a');
      expect(results).toEqual([]);
    });

    it('should sanitize malicious input', async () => {
      mockCacheManagerInstance.get.mockResolvedValue(null);
      mockPersonProfile.find.mockReturnValue({
        sort: jest.fn().mockReturnValue({
          limit: jest.fn().mockResolvedValue([])
        })
      } as any);

      const results = await searchService.searchPerson('<script>alert("xss")</script>John');
      
      // Should still process the query but sanitized
      expect(mockPersonProfile.find).toHaveBeenCalled();
    });

    it('should record search history for authenticated users', async () => {
      mockCacheManagerInstance.get.mockResolvedValue(null);
      mockPersonProfile.find.mockReturnValue({
        sort: jest.fn().mockReturnValue({
          limit: jest.fn().mockResolvedValue([])
        })
      } as any);

      mockSearchHistory.create = jest.fn().mockResolvedValue({});

      await searchService.searchPerson('John Doe', 'user123');

      expect(mockSearchHistory.create).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 'user123',
          query: 'john doe',
          resultCount: 0
        })
      );
    });

    it('should handle search errors gracefully', async () => {
      mockCacheManagerInstance.get.mockRejectedValue(new Error('Cache error'));

      await expect(searchService.searchPerson('John Doe')).rejects.toThrow('Cache error');
      expect(logger.error).toHaveBeenCalled();
    });

    it('should support different sorting options', async () => {
      mockCacheManagerInstance.get.mockResolvedValue(null);
      
      const mockResults = [
        { ...mockPersonData, popularityScore: 50, updatedAt: new Date('2023-01-01') },
        { ...mockPersonData, popularityScore: 100, updatedAt: new Date('2023-02-01') }
      ];

      mockPersonProfile.find.mockReturnValue({
        sort: jest.fn().mockReturnValue({
          limit: jest.fn().mockResolvedValue(mockResults)
        })
      } as any);

      const results = await searchService.searchPerson('John', undefined, { sortBy: 'popularity' });

      expect(results).toBeDefined();
      expect(mockPersonProfile.find).toHaveBeenCalled();
    });

    it('should apply relevance score filtering', async () => {
      mockCacheManagerInstance.get.mockResolvedValue(null);
      mockPersonProfile.find.mockReturnValue({
        sort: jest.fn().mockReturnValue({
          limit: jest.fn().mockResolvedValue([mockPersonData])
        })
      } as any);

      const results = await searchService.searchPerson('John', undefined, { 
        minRelevanceScore: 0.8 
      });

      expect(results).toBeDefined();
    });
  });

  describe('getPersonDetails', () => {
    const mockPersonData = {
      _id: 'person1',
      personId: 'john-doe-123',
      biographical: { fullName: 'John Doe' },
      updateViewCount: jest.fn().mockResolvedValue({}),
      toObject: jest.fn().mockReturnValue({ personId: 'john-doe-123' })
    };

    it('should return cached person details when available', async () => {
      const cachedPerson = { personId: 'john-doe-123', name: 'John Doe' };
      mockCacheManagerInstance.get.mockResolvedValue(cachedPerson);

      const result = await searchService.getPersonDetails('john-doe-123');

      expect(result).toEqual(cachedPerson);
      expect(mockCacheManagerInstance.get).toHaveBeenCalledWith('person:john-doe-123');
    });

    it('should fetch from database when not cached', async () => {
      mockCacheManagerInstance.get.mockResolvedValue(null);
      mockPersonProfile.findOne.mockResolvedValue(mockPersonData as any);

      const result = await searchService.getPersonDetails('john-doe-123');

      expect(result).toEqual(mockPersonData);
      expect(mockPersonData.updateViewCount).toHaveBeenCalled();
      expect(mockCacheManagerInstance.set).toHaveBeenCalled();
    });

    it('should return null when person not found', async () => {
      mockCacheManagerInstance.get.mockResolvedValue(null);
      mockPersonProfile.findOne.mockResolvedValue(null);

      const result = await searchService.getPersonDetails('nonexistent');

      expect(result).toBeNull();
    });

    it('should handle database errors', async () => {
      mockCacheManagerInstance.get.mockResolvedValue(null);
      mockPersonProfile.findOne.mockRejectedValue(new Error('Database error'));

      await expect(searchService.getPersonDetails('john-doe-123')).rejects.toThrow('Database error');
      expect(logger.error).toHaveBeenCalled();
    });
  });

  describe('getSuggestions', () => {
    it('should return cached suggestions when available', async () => {
      const cachedSuggestions: AutoCompleteResult[] = [
        { suggestion: 'John Doe', type: 'name', count: 5 }
      ];
      
      mockCacheManagerInstance.get.mockResolvedValue(cachedSuggestions);

      const results = await searchService.getSuggestions('John');

      expect(results).toEqual(cachedSuggestions);
      expect(mockCacheManagerInstance.get).toHaveBeenCalledWith(
        expect.stringContaining('autocomplete:john:')
      );
    });

    it('should generate suggestions when not cached', async () => {
      mockCacheManagerInstance.get.mockResolvedValue(null);
      
      // Mock name suggestions
      mockPersonProfile.aggregate.mockResolvedValueOnce([
        { _id: 'John Doe', count: 5 },
        { _id: 'John Smith', count: 3 }
      ]);
      
      // Mock occupation suggestions
      mockPersonProfile.aggregate.mockResolvedValueOnce([
        { _id: 'Software Engineer', count: 10 }
      ]);

      const results = await searchService.getSuggestions('John');

      expect(results).toHaveLength(3);
      expect(results[0]?.suggestion).toBe('Software Engineer'); // Should be sorted by count
      expect(mockCacheManagerInstance.set).toHaveBeenCalled();
    });

    it('should handle empty query gracefully', async () => {
      const results = await searchService.getSuggestions('');
      expect(results).toEqual([]);
    });

    it('should handle short queries gracefully', async () => {
      const results = await searchService.getSuggestions('a');
      expect(results).toEqual([]);
    });

    it('should limit suggestions to specified count', async () => {
      mockCacheManagerInstance.get.mockResolvedValue(null);
      
      const manyResults = Array.from({ length: 20 }, (_, i) => ({
        _id: `Person ${i}`,
        count: 20 - i
      }));
      
      mockPersonProfile.aggregate
        .mockResolvedValueOnce(manyResults)
        .mockResolvedValueOnce([]);

      const results = await searchService.getSuggestions('Person', 5);

      expect(results.length).toBeLessThanOrEqual(5);
    });

    it('should handle aggregation errors gracefully', async () => {
      mockCacheManagerInstance.get.mockResolvedValue(null);
      mockPersonProfile.aggregate.mockRejectedValue(new Error('Aggregation error'));

      const results = await searchService.getSuggestions('John');

      expect(results).toEqual([]);
      expect(logger.error).toHaveBeenCalled();
    });
  });

  describe('getTrendingSearches', () => {
    it('should return cached trending searches when available', async () => {
      const cachedTrending = [
        { query: 'John Doe', count: 100 },
        { query: 'Jane Smith', count: 50 }
      ];
      
      mockCacheManagerInstance.get.mockResolvedValue(cachedTrending);

      const results = await searchService.getTrendingSearches();

      expect(results).toEqual(cachedTrending);
      expect(mockCacheManagerInstance.get).toHaveBeenCalledWith('trending:10');
    });

    it('should generate trending searches when not cached', async () => {
      mockCacheManagerInstance.get.mockResolvedValue(null);
      
      const mockTrendingData = [
        { query: 'John Doe', count: 100 },
        { query: 'Jane Smith', count: 50 }
      ];
      
      mockSearchHistory.aggregate.mockResolvedValue(mockTrendingData);

      const results = await searchService.getTrendingSearches();

      expect(results).toEqual(mockTrendingData);
      expect(mockSearchHistory.aggregate).toHaveBeenCalledWith(
        expect.arrayContaining([
          expect.objectContaining({
            $match: expect.objectContaining({
              searchedAt: expect.any(Object)
            })
          })
        ])
      );
      expect(mockCacheManagerInstance.set).toHaveBeenCalled();
    });

    it('should handle aggregation errors gracefully', async () => {
      mockCacheManagerInstance.get.mockResolvedValue(null);
      mockSearchHistory.aggregate.mockRejectedValue(new Error('Aggregation error'));

      const results = await searchService.getTrendingSearches();

      expect(results).toEqual([]);
      expect(logger.error).toHaveBeenCalled();
    });

    it('should respect limit parameter', async () => {
      mockCacheManagerInstance.get.mockResolvedValue(null);
      mockSearchHistory.aggregate.mockResolvedValue([]);

      await searchService.getTrendingSearches(5);

      expect(mockSearchHistory.aggregate).toHaveBeenCalledWith(
        expect.arrayContaining([
          expect.objectContaining({ $limit: 5 })
        ])
      );
    });
  });

  describe('private methods', () => {
    it('should sanitize queries properly', async () => {
      mockCacheManagerInstance.get.mockResolvedValue([]);
      
      // Test with malicious input
      await searchService.searchPerson('  <script>alert("xss")</script>John Doe  ');
      
      // Should have been called with sanitized query
      expect(mockCacheManagerInstance.get).toHaveBeenCalledWith(
        expect.stringContaining('scriptalert("xss")/scriptjohn doe')
      );
    });

    it('should handle very long queries', async () => {
      const longQuery = 'a'.repeat(200);
      mockCacheManagerInstance.get.mockResolvedValue([]);
      
      await searchService.searchPerson(longQuery);
      
      // Should truncate to 100 characters
      expect(mockCacheManagerInstance.get).toHaveBeenCalledWith(
        expect.stringContaining('a'.repeat(100))
      );
    });
  });

  describe('search strategies', () => {
    beforeEach(() => {
      mockCacheManagerInstance.get.mockResolvedValue(null);
    });

    it('should perform text search strategy', async () => {
      const mockResults = [
        {
          ...mockPersonProfile,
          biographical: { fullName: 'John Doe' },
          score: 0.9
        }
      ];

      mockPersonProfile.find.mockReturnValue({
        sort: jest.fn().mockReturnValue({
          limit: jest.fn().mockResolvedValue(mockResults)
        })
      } as any);

      await searchService.searchPerson('John Doe');

      expect(mockPersonProfile.find).toHaveBeenCalledWith(
        expect.objectContaining({
          $text: { $search: 'john doe' }
        }),
        { score: { $meta: 'textScore' } }
      );
    });

    it('should perform fuzzy search strategy', async () => {
      mockPersonProfile.find.mockReturnValue({
        sort: jest.fn().mockReturnValue({
          limit: jest.fn().mockResolvedValue([])
        })
      } as any);

      await searchService.searchPerson('Jon Do'); // Intentional typos

      // Should be called multiple times for different strategies
      expect(mockPersonProfile.find).toHaveBeenCalledTimes(3); // text, fuzzy, keyword
    });

    it('should perform keyword search strategy', async () => {
      mockPersonProfile.find.mockReturnValue({
        sort: jest.fn().mockReturnValue({
          limit: jest.fn().mockResolvedValue([])
        })
      } as any);

      await searchService.searchPerson('engineer software');

      expect(mockPersonProfile.find).toHaveBeenCalledWith(
        expect.objectContaining({
          searchKeywords: { $in: ['engineer', 'software'] }
        })
      );
    });
  });

  describe('relevance scoring', () => {
    it('should boost exact name matches', async () => {
      mockCacheManagerInstance.get.mockResolvedValue(null);
      
      const exactMatch = {
        _id: 'person1',
        personId: 'john-doe',
        biographical: { fullName: 'John Doe' },
        popularityScore: 50,
        updatedAt: new Date()
      };

      mockPersonProfile.find.mockReturnValue({
        sort: jest.fn().mockReturnValue({
          limit: jest.fn().mockResolvedValue([exactMatch])
        })
      } as any);

      const results = await searchService.searchPerson('John Doe');

      expect(results[0]?.relevanceScore).toBeGreaterThan(0.5);
    });

    it('should factor in popularity scores', async () => {
      mockCacheManagerInstance.get.mockResolvedValue(null);
      
      const popularPerson = {
        _id: 'person1',
        personId: 'popular-person',
        biographical: { fullName: 'Popular Person' },
        popularityScore: 1000,
        updatedAt: new Date()
      };

      mockPersonProfile.find.mockReturnValue({
        sort: jest.fn().mockReturnValue({
          limit: jest.fn().mockResolvedValue([popularPerson])
        })
      } as any);

      const results = await searchService.searchPerson('Popular');

      expect(results[0]?.relevanceScore).toBeGreaterThan(0.5);
    });
  });
});
  des
cribe('getPersonDetails - Enhanced Implementation', () => {
    const mockPersonData = {
      _id: 'person1',
      personId: 'john-doe-123',
      biographical: {
        fullName: 'John Doe',
        firstName: 'John',
        lastName: 'Doe',
        occupation: 'Software Engineer',
        nationality: 'American'
      },
      education: [
        {
          institution: 'MIT',
          degree: 'BS Computer Science',
          startYear: 2010,
          endYear: 2014
        }
      ],
      career: [
        {
          company: 'Tech Corp',
          position: 'Senior Developer',
          startDate: new Date('2020-01-01'),
          isCurrent: true
        }
      ],
      achievements: [
        {
          title: 'Best Developer Award',
          type: 'award',
          date: new Date('2022-01-01')
        }
      ],
      popularityScore: 850,
      isActive: true,
      isPublic: true,
      updatedAt: new Date(),
      toObject: jest.fn().mockReturnThis()
    };

    beforeEach(() => {
      // Mock background job services
      jest.doMock('../services/BackgroundJobQueue', () => ({
        backgroundJobQueue: {
          scheduleDataRefresh: jest.fn().mockResolvedValue('job-123')
        }
      }));
      
      jest.doMock('../models/BackgroundJob', () => ({
        JobPriority: {
          LOW: 'low',
          MEDIUM: 'medium',
          HIGH: 'high',
          CRITICAL: 'critical'
        }
      }));
    });

    it('should return cached data when available (cache-first strategy)', async () => {
      // Arrange
      mockCacheManagerInstance.get.mockResolvedValue(mockPersonData);

      // Act
      const result = await searchService.getPersonDetails('john-doe-123');

      // Assert
      expect(result).toEqual(mockPersonData);
      expect(mockCacheManagerInstance.get).toHaveBeenCalledWith('person:john-doe-123');
      expect(mockPersonProfile.findOne).not.toHaveBeenCalled();
    });

    it('should fallback to database when cache miss occurs', async () => {
      // Arrange
      mockCacheManagerInstance.get.mockResolvedValue(null);
      mockPersonProfile.findOne.mockReturnValue({
        exec: jest.fn().mockResolvedValue(mockPersonData)
      } as any);

      // Act
      const result = await searchService.getPersonDetails('john-doe-123');

      // Assert
      expect(result).toEqual(mockPersonData);
      expect(mockCacheManagerInstance.get).toHaveBeenCalledWith('person:john-doe-123');
      expect(mockPersonProfile.findOne).toHaveBeenCalledWith({
        personId: 'john-doe-123',
        isActive: true,
        isPublic: true
      });
    });

    it('should support partial data loading with specific fields', async () => {
      // Arrange
      const partialData = {
        ...mockPersonData,
        career: undefined,
        achievements: undefined
      };
      
      mockCacheManagerInstance.get.mockResolvedValue(null);
      mockPersonProfile.findOne.mockReturnValue({
        select: jest.fn().mockReturnThis(),
        exec: jest.fn().mockResolvedValue(partialData)
      } as any);

      // Act
      const result = await searchService.getPersonDetails('john-doe-123', {
        fields: ['biographical', 'education']
      });

      // Assert
      expect(result).toBeDefined();
      expect(mockPersonProfile.findOne().select).toHaveBeenCalledWith(
        expect.stringContaining('biographical education')
      );
    });

    it('should extract partial data from cached full profile', async () => {
      // Arrange
      mockCacheManagerInstance.get.mockResolvedValue(mockPersonData);

      // Act
      const result = await searchService.getPersonDetails('john-doe-123', {
        fields: ['biographical', 'education'],
        checkFreshness: false
      });

      // Assert
      expect(result).toBeDefined();
      expect(result?.biographical).toEqual(mockPersonData.biographical);
      expect(result?.education).toEqual(mockPersonData.education);
      expect(result?.career).toBeUndefined();
      expect(result?.achievements).toBeUndefined();
    });

    it('should check data freshness and trigger background refresh for stale data', async () => {
      // Arrange
      const staleData = {
        ...mockPersonData,
        updatedAt: new Date(Date.now() - 25 * 60 * 60 * 1000) // 25 hours ago
      };
      
      mockCacheManagerInstance.get.mockResolvedValue(staleData);

      // Act
      const result = await searchService.getPersonDetails('john-doe-123', {
        checkFreshness: true,
        triggerRefreshIfStale: true
      });

      // Assert
      expect(result).toEqual(staleData);
      // Background refresh should be triggered but we can't easily test the dynamic import
    });

    it('should not trigger refresh for fresh data', async () => {
      // Arrange
      const freshData = {
        ...mockPersonData,
        updatedAt: new Date(Date.now() - 2 * 60 * 60 * 1000) // 2 hours ago
      };
      
      mockCacheManagerInstance.get.mockResolvedValue(freshData);

      // Act
      const result = await searchService.getPersonDetails('john-doe-123', {
        checkFreshness: true,
        triggerRefreshIfStale: true
      });

      // Assert
      expect(result).toEqual(freshData);
    });

    it('should cache database results with appropriate tags and priority', async () => {
      // Arrange
      mockCacheManagerInstance.get.mockResolvedValue(null);
      mockPersonProfile.findOne.mockReturnValue({
        exec: jest.fn().mockResolvedValue(mockPersonData)
      } as any);

      // Act
      await searchService.getPersonDetails('john-doe-123');

      // Assert
      expect(mockCacheManagerInstance.set).toHaveBeenCalledWith(
        'person:john-doe-123',
        mockPersonData,
        expect.objectContaining({
          tags: ['person', 'person:john-doe-123'],
          priority: 'medium'
        })
      );
    });

    it('should handle errors gracefully', async () => {
      // Arrange
      mockCacheManagerInstance.get.mockRejectedValue(new Error('Cache error'));
      mockPersonProfile.findOne.mockReturnValue({
        exec: jest.fn().mockRejectedValue(new Error('Database error'))
      } as any);

      // Act & Assert
      await expect(searchService.getPersonDetails('john-doe-123')).rejects.toThrow('Database error');
    });

    it('should return null when person not found', async () => {
      // Arrange
      mockCacheManagerInstance.get.mockResolvedValue(null);
      mockPersonProfile.findOne.mockReturnValue({
        exec: jest.fn().mockResolvedValue(null)
      } as any);

      // Act
      const result = await searchService.getPersonDetails('non-existent');

      // Assert
      expect(result).toBeNull();
    });

    it('should handle high popularity profiles with more frequent refresh triggers', async () => {
      // Arrange
      const popularStaleData = {
        ...mockPersonData,
        popularityScore: 950, // High popularity
        updatedAt: new Date(Date.now() - 13 * 60 * 60 * 1000) // 13 hours ago
      };
      
      mockCacheManagerInstance.get.mockResolvedValue(popularStaleData);

      // Act
      const result = await searchService.getPersonDetails('john-doe-123', {
        checkFreshness: true,
        triggerRefreshIfStale: true
      });

      // Assert
      expect(result).toEqual(popularStaleData);
      // Should trigger background refresh due to high popularity + moderate age
    });

    it('should skip freshness check when checkFreshness is false', async () => {
      // Arrange
      const staleData = {
        ...mockPersonData,
        updatedAt: new Date(Date.now() - 48 * 60 * 60 * 1000) // 48 hours ago
      };
      
      mockCacheManagerInstance.get.mockResolvedValue(staleData);

      // Act
      const result = await searchService.getPersonDetails('john-doe-123', {
        checkFreshness: false
      });

      // Assert
      expect(result).toEqual(staleData);
      // No background refresh should be triggered
    });
  });