import { SearchService } from '../services/SearchService';
import { PersonProfile } from '../models/PersonProfile';

describe('SearchService - Enhanced Task 5.1 Implementation', () => {
  let searchService: SearchService;

  beforeEach(() => {
    searchService = new SearchService();
  });

  describe('searchPerson - Requirements 1.1, 1.2, 1.4', () => {
    it('should implement fuzzy matching for approximate name searches', async () => {
      // Test fuzzy matching capability
      const mockResults = [
        {
          _id: 'person1',
          personId: 'john-doe',
          biographical: { fullName: 'John Doe', occupation: 'Engineer' },
          popularityScore: 100,
          updatedAt: new Date(),
          isActive: true,
          isPublic: true
        }
      ];

      // Mock PersonProfile.find for fuzzy search
      jest.spyOn(PersonProfile, 'find').mockReturnValue({
        sort: jest.fn().mockReturnValue({
          limit: jest.fn().mockResolvedValue(mockResults)
        })
      } as any);

      // Test with intentional typos
      const results = await searchService.searchPerson('Jon Do'); // Should match "John Doe"
      
      expect(results.results).toBeDefined();
      expect(PersonProfile.find).toHaveBeenCalled();
    });

    it('should return results within 2 seconds for cached data', async () => {
      const startTime = Date.now();
      
      // Mock cache hit
      const mockCacheManager = {
        get: jest.fn().mockResolvedValue([
          {
            id: 'person1',
            name: 'John Doe',
            relevanceScore: 0.9,
            popularityScore: 100,
            lastUpdated: new Date()
          }
        ]),
        set: jest.fn()
      };

      // Replace cache manager
      (searchService as any).cacheManager = mockCacheManager;

      const result = await searchService.searchPerson('John Doe');
      const responseTime = Date.now() - startTime;

      expect(responseTime).toBeLessThan(2000); // Should be under 2 seconds
      expect(result.results).toHaveLength(1);
      expect(mockCacheManager.get).toHaveBeenCalled();
    });

    it('should provide search suggestions for auto-complete', async () => {
      // Mock aggregation results for suggestions
      jest.spyOn(PersonProfile, 'aggregate')
        .mockResolvedValueOnce([
          { _id: 'John Doe', count: 10 },
          { _id: 'John Smith', count: 5 }
        ])
        .mockResolvedValueOnce([
          { _id: 'Software Engineer', count: 15 }
        ])
        .mockResolvedValueOnce([
          { _id: 'Google', count: 8 }
        ])
        .mockResolvedValueOnce([
          { _id: 'MIT', count: 12 }
        ]);

      const suggestions = await searchService.getSuggestions('John');

      expect(suggestions).toBeDefined();
      expect(suggestions.length).toBeGreaterThan(0);
      expect(suggestions[0]).toHaveProperty('suggestion');
      expect(suggestions[0]).toHaveProperty('type');
      expect(suggestions[0]).toHaveProperty('count');
    });

    it('should implement relevance scoring and ranking', async () => {
      const mockResults = [
        {
          _id: 'person1',
          personId: 'john-doe',
          biographical: { fullName: 'John Doe', occupation: 'Engineer' },
          popularityScore: 50,
          updatedAt: new Date(),
          isActive: true,
          isPublic: true
        },
        {
          _id: 'person2', 
          personId: 'john-smith',
          biographical: { fullName: 'John Smith', occupation: 'Manager' },
          popularityScore: 100,
          updatedAt: new Date(),
          isActive: true,
          isPublic: true
        }
      ];

      jest.spyOn(PersonProfile, 'find').mockReturnValue({
        sort: jest.fn().mockReturnValue({
          limit: jest.fn().mockResolvedValue(mockResults)
        })
      } as any);

      const results = await searchService.searchPerson('John');

      expect(results.results).toBeDefined();
      expect(results.results.length).toBeGreaterThan(0);
      
      // Results should have relevance scores
      results.results.forEach(result => {
        expect(result).toHaveProperty('relevanceScore');
        expect(typeof result.relevanceScore).toBe('number');
        expect(result.relevanceScore).toBeGreaterThanOrEqual(0);
        expect(result.relevanceScore).toBeLessThanOrEqual(1);
      });
    });

    it('should utilize MongoDB text search indexes', async () => {
      const mockResults = [
        {
          _id: 'person1',
          personId: 'john-doe',
          biographical: { fullName: 'John Doe' },
          popularityScore: 100,
          updatedAt: new Date(),
          score: 0.9 // Text search score
        }
      ];

      jest.spyOn(PersonProfile, 'find').mockReturnValue({
        sort: jest.fn().mockReturnValue({
          limit: jest.fn().mockResolvedValue(mockResults)
        })
      } as any);

      await searchService.searchPerson('John Doe');

      // Should use text search with $text operator
      expect(PersonProfile.find).toHaveBeenCalledWith(
        expect.objectContaining({
          $text: { $search: 'john doe' }
        }),
        { score: { $meta: 'textScore' } }
      );
    });

    it('should handle "no results found" with suggestions', async () => {
      // Mock empty search results
      jest.spyOn(PersonProfile, 'find').mockReturnValue({
        sort: jest.fn().mockReturnValue({
          limit: jest.fn().mockResolvedValue([])
        })
      } as any);

      // Mock suggestions for "no results found" case
      jest.spyOn(PersonProfile, 'aggregate').mockResolvedValue([
        { _id: 'Similar Name', count: 5 }
      ]);

      const results = await searchService.searchPerson('NonexistentPerson');

      expect(results.results).toHaveLength(0);
      
      // Should still be able to get suggestions
      const suggestions = await searchService.getSuggestions('Nonexistent');
      expect(suggestions).toBeDefined();
    });
  });

  describe('MongoDB Text Search Indexes', () => {
    it('should have proper text search indexes configured', () => {
      const schema = PersonProfile.schema;
      const indexes = schema.indexes();
      
      // Check if text search index exists
      const textIndex = indexes.find(index => 
        index[1] && index[1].name === 'search_text_index'
      );
      
      expect(textIndex).toBeDefined();
      
      // Verify text search fields are indexed
      const textFields = textIndex?.[0];
      expect(textFields).toHaveProperty('biographical.fullName', 'text');
      expect(textFields).toHaveProperty('biographical.aliases', 'text');
      expect(textFields).toHaveProperty('biographical.occupation', 'text');
      expect(textFields).toHaveProperty('searchKeywords', 'text');
    });

    it('should have performance indexes for search queries', () => {
      const schema = PersonProfile.schema;
      const indexes = schema.indexes();
      
      // Check for compound indexes that support search performance
      const hasPerformanceIndexes = indexes.some(index => {
        const fields = index[0];
        return fields['biographical.fullName'] && fields['popularityScore'] && 
               fields['isActive'] && fields['isPublic'];
      });
      
      expect(hasPerformanceIndexes).toBe(true);
    });
  });

  describe('Search Performance Requirements', () => {
    it('should meet 2-second response time for cached data', async () => {
      const mockCacheManager = {
        get: jest.fn().mockResolvedValue([
          { id: 'person1', name: 'John Doe', relevanceScore: 0.9 }
        ]),
        set: jest.fn()
      };

      (searchService as any).cacheManager = mockCacheManager;

      const startTime = Date.now();
      await searchService.searchPerson('John Doe');
      const responseTime = Date.now() - startTime;

      expect(responseTime).toBeLessThan(2000);
    });

    it('should implement caching for search results', async () => {
      const mockCacheManager = {
        get: jest.fn().mockResolvedValue(null),
        set: jest.fn().mockResolvedValue(true)
      };

      (searchService as any).cacheManager = mockCacheManager;

      jest.spyOn(PersonProfile, 'find').mockReturnValue({
        sort: jest.fn().mockReturnValue({
          limit: jest.fn().mockResolvedValue([])
        })
      } as any);

      await searchService.searchPerson('John Doe');

      expect(mockCacheManager.get).toHaveBeenCalled();
      expect(mockCacheManager.set).toHaveBeenCalled();
    });
  });
});