import { WikipediaService } from '../services/WikipediaService';

// Simple test without complex mocking
describe('WikipediaService - Simple Tests', () => {
  let wikipediaService: WikipediaService;

  beforeEach(() => {
    // Mock axios at the module level
    jest.doMock('axios', () => ({
      __esModule: true,
      default: {
        create: jest.fn(() => ({
          get: jest.fn(),
          interceptors: {
            response: {
              use: jest.fn()
            }
          }
        }))
      }
    }));

    // Mock logger
    jest.doMock('../utils/logger', () => ({
      __esModule: true,
      default: {
        info: jest.fn(),
        error: jest.fn(),
        warn: jest.fn()
      }
    }));
  });

  describe('parseBiographicalInfo', () => {
    it('should extract birth date from text', () => {
      // Create service instance after mocking
      wikipediaService = new WikipediaService();
      
      const extract = 'Albert Einstein was born on 14 March 1879 in Ulm, Germany.';
      
      const result = wikipediaService.parseBiographicalInfo(extract);

      expect(result.birthDate).toBe('14 March 1879');
      expect(result.birthPlace).toBe('Ulm, Germany');
    });

    it('should extract occupation from text', () => {
      wikipediaService = new WikipediaService();
      
      const extract = 'Albert Einstein was a German-born theoretical physicist.';
      
      const result = wikipediaService.parseBiographicalInfo(extract);

      expect(result.occupation).toBe('German-born theoretical physicist');
    });

    it('should extract death date from text', () => {
      wikipediaService = new WikipediaService();
      
      const extract = 'Albert Einstein died on 18 April 1955 in Princeton, New Jersey.';
      
      const result = wikipediaService.parseBiographicalInfo(extract);

      expect(result.deathDate).toBe('18 April 1955');
    });

    it('should handle text with no biographical information', () => {
      wikipediaService = new WikipediaService();
      
      const extract = 'This is some random text without biographical information.';
      
      const result = wikipediaService.parseBiographicalInfo(extract);

      expect(Object.keys(result)).toHaveLength(0);
    });

    it('should extract nationality from occupation', () => {
      wikipediaService = new WikipediaService();
      
      const extract = 'Albert Einstein was a German theoretical physicist.';
      
      const result = wikipediaService.parseBiographicalInfo(extract);


      expect(result.nationality).toBe('German');
    });
  });
});