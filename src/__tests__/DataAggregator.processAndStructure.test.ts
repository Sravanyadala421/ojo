import { DataAggregator, RawPersonData } from '../services/DataAggregator';

describe('DataAggregator - processAndStructure', () => {
  let dataAggregator: DataAggregator;

  beforeEach(() => {
    dataAggregator = new DataAggregator();
  });

  describe('processAndStructure method', () => {
    it('should process and structure raw data with basic functionality', async () => {
      // Simple mock data with just Wikipedia to avoid LinkedIn service issues
      const mockRawData: RawPersonData = {
        wikipedia: {
          title: 'John Doe',
          extract: 'John Doe (born January 1, 1980) is an American software engineer.',
          fullUrl: 'https://en.wikipedia.org/wiki/John_Doe',
          lastModified: '2023-01-01T00:00:00Z',
          images: [],
          categories: []
        }
      };

      const result = await dataAggregator.processAndStructure(mockRawData);

      // Verify basic structure
      expect(result).toBeDefined();
      expect(result.biographical).toBeDefined();
      expect(result.education).toBeDefined();
      expect(result.career).toBeDefined();
      expect(result.achievements).toBeDefined();
      expect(result.dataSources).toBeDefined();

      // Verify biographical information
      expect(result.biographical?.fullName).toBe('John Doe');

      // Verify arrays are initialized
      expect(Array.isArray(result.education)).toBe(true);
      expect(Array.isArray(result.career)).toBe(true);
      expect(Array.isArray(result.achievements)).toBe(true);
      expect(Array.isArray(result.dataSources)).toBe(true);

      // Verify data quality metrics
      expect(result.dataQuality).toBeDefined();
      expect(typeof result.dataQuality?.completeness).toBe('number');
      expect(typeof result.dataQuality?.accuracy).toBe('number');
    });

    it('should handle empty raw data gracefully', async () => {
      const mockRawData: RawPersonData = {};

      const result = await dataAggregator.processAndStructure(mockRawData);

      expect(result).toBeDefined();
      expect(result.biographical).toBeDefined();
      expect(result.education).toEqual([]);
      expect(result.career).toEqual([]);
      expect(result.achievements).toEqual([]);
      expect(result.dataSources).toEqual([]);
      expect(result.dataQuality?.sourceCount).toBe(0);
    });

    it('should generate search keywords from processed data', async () => {
      const mockRawData: RawPersonData = {
        wikipedia: {
          title: 'Jane Smith',
          extract: 'Jane Smith is a researcher.',
          fullUrl: 'https://en.wikipedia.org/wiki/Jane_Smith',
          lastModified: '2023-01-01T00:00:00Z',
          images: [],
          categories: []
        }
      };

      const result = await dataAggregator.processAndStructure(mockRawData);

      expect(result.searchKeywords).toBeDefined();
      expect(Array.isArray(result.searchKeywords)).toBe(true);
      expect(result.searchKeywords?.length).toBeGreaterThan(0);
      
      // Should contain name-based keywords
      expect(result.searchKeywords).toContain('jane smith');
    });

    it('should handle empty raw data gracefully', async () => {
      const mockRawData: RawPersonData = {};

      const result = await dataAggregator.processAndStructure(mockRawData);

      expect(result).toBeDefined();
      expect(result.biographical).toBeDefined();
      expect(result.education).toEqual([]);
      expect(result.career).toEqual([]);
      expect(result.achievements).toEqual([]);
      expect(result.dataSources).toEqual([]);
      expect(result.dataQuality?.sourceCount).toBe(0);
    });
  });

  describe('data quality and metrics', () => {
    it('should calculate data quality metrics correctly', async () => {
      const mockRawData: RawPersonData = {
        wikipedia: {
          title: 'Test Person',
          extract: 'Test Person is a software engineer.',
          fullUrl: 'https://en.wikipedia.org/wiki/Test_Person',
          lastModified: '2023-01-01T00:00:00Z',
          images: [],
          categories: []
        }
      };

      const result = await dataAggregator.processAndStructure(mockRawData);

      // Should have data quality metrics
      expect(result.dataQuality).toBeDefined();
      expect(typeof result.dataQuality?.completeness).toBe('number');
      expect(typeof result.dataQuality?.accuracy).toBe('number');
      expect(typeof result.dataQuality?.sourceCount).toBe('number');
      expect(result.dataQuality?.freshness).toBeInstanceOf(Date);
      
      // Should have basic metadata
      expect(result.personId).toBeDefined();
      expect(result.slug).toBeDefined();
      expect(result.cacheExpiry).toBeInstanceOf(Date);
      expect(result.lastFetched).toBeInstanceOf(Date);
    });
  });
});