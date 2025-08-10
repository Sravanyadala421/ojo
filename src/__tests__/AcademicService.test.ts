import { AcademicService } from '../services/AcademicService';
import { AcademicSearchResult, Publication, EducationRecord } from '../types/academic';
import axios from 'axios';

// Mock axios
jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

interface MockAxiosResponse {
  data: any;
  status: number;
  statusText: string;
  headers: any;
  config: any;
}

describe('AcademicService', () => {
  let academicService: AcademicService;

  beforeEach(() => {
    academicService = new AcademicService();
    jest.clearAllMocks();
  });

  describe('searchSemanticScholar', () => {
    it('should search for academic publications successfully', async () => {
      const mockAuthorSearchResponse: MockAxiosResponse = {
        data: {
          data: [
            {
              authorId: '123456',
              name: 'John Doe'
            }
          ]
        },
        status: 200,
        statusText: 'OK',
        headers: {},
        config: {} as any
      };

      const mockAuthorDetailsResponse: MockAxiosResponse = {
        data: {
          authorId: '123456',
          name: 'John Doe',
          affiliations: ['University of Example'],
          paperCount: 50,
          citationCount: 1000,
          hIndex: 15,
          papers: [
            {
              paperId: 'paper1',
              title: 'Machine Learning in Practice',
              authors: [{ name: 'John Doe' }],
              year: 2023,
              venue: 'Journal of AI',
              citationCount: 25,
              url: 'https://example.com/paper1',
              abstract: 'This paper discusses machine learning applications...'
            }
          ]
        },
        status: 200,
        statusText: 'OK',
        headers: {},
        config: {} as any
      };

      mockedAxios.get
        .mockResolvedValueOnce(mockAuthorSearchResponse)
        .mockResolvedValueOnce(mockAuthorDetailsResponse);

      const results = await academicService.searchSemanticScholar('John Doe');

      expect(results).toHaveLength(1);
      expect(results[0]).toMatchObject({
        id: 'paper1',
        title: 'Machine Learning in Practice',
        authors: ['John Doe'],
        year: 2023,
        venue: 'Journal of AI',
        citationCount: 25,
        source: 'semantic_scholar'
      });
    });

    it('should handle API errors gracefully', async () => {
      mockedAxios.get.mockRejectedValue(new Error('API Error'));

      const results = await academicService.searchSemanticScholar('John Doe');

      expect(results).toEqual([]);
    });

    it('should handle empty search results', async () => {
      const mockEmptyResponse: MockAxiosResponse = {
        data: {
          data: []
        },
        status: 200,
        statusText: 'OK',
        headers: {},
        config: {} as any
      };

      mockedAxios.get.mockResolvedValue(mockEmptyResponse);

      const results = await academicService.searchSemanticScholar('Unknown Person');

      expect(results).toEqual([]);
    });
  });

  describe('searchCrossRef', () => {
    it('should search CrossRef successfully', async () => {
      const mockCrossRefResponse: MockAxiosResponse = {
        data: {
          message: {
            items: [
              {
                DOI: '10.1000/example',
                title: ['Example Research Paper'],
                author: [
                  { given: 'John', family: 'Doe' }
                ],
                'published-print': {
                  'date-parts': [[2023]]
                },
                'container-title': ['Example Journal'],
                'is-referenced-by-count': 15,
                URL: 'https://example.com/paper',
                abstract: 'This is an example abstract...'
              }
            ]
          }
        },
        status: 200,
        statusText: 'OK',
        headers: {},
        config: {} as any
      };

      mockedAxios.get.mockResolvedValue(mockCrossRefResponse);

      const results = await academicService.searchCrossRef('John Doe');

      expect(results).toHaveLength(1);
      expect(results[0]).toMatchObject({
        id: '10.1000/example',
        title: 'Example Research Paper',
        authors: ['John Doe'],
        year: 2023,
        venue: 'Example Journal',
        citationCount: 15,
        source: 'crossref'
      });
    });

    it('should handle missing data gracefully', async () => {
      const mockIncompleteResponse: MockAxiosResponse = {
        data: {
          message: {
            items: [
              {
                DOI: '10.1000/incomplete',
                title: ['Incomplete Paper'],
                // Missing author, year, etc.
                'container-title': ['Some Journal'],
                'is-referenced-by-count': 0,
                URL: 'https://example.com/incomplete'
              }
            ]
          }
        },
        status: 200,
        statusText: 'OK',
        headers: {},
        config: {} as any
      };

      mockedAxios.get.mockResolvedValue(mockIncompleteResponse);

      const results = await academicService.searchCrossRef('John Doe');

      expect(results).toHaveLength(1);
      expect(results[0]).toMatchObject({
        id: '10.1000/incomplete',
        title: 'Incomplete Paper',
        authors: [],
        year: 0,
        venue: 'Some Journal',
        citationCount: 0,
        source: 'crossref'
      });
    });
  });

  describe('extractEducationHistory', () => {
    it('should extract education records from academic results', async () => {
      const mockResults: AcademicSearchResult[] = [
        {
          id: '1',
          title: 'Research Paper',
          authors: ['John Doe'],
          year: 2023,
          venue: 'MIT Conference',
          citationCount: 10,
          url: 'https://example.com',
          snippet: 'Research conducted at University of California Berkeley',
          source: 'semantic_scholar'
        },
        {
          id: '2',
          title: 'Another Paper',
          authors: ['John Doe'],
          year: 2022,
          venue: 'Stanford Journal',
          citationCount: 5,
          url: 'https://example.com',
          snippet: 'Work done at Stanford University',
          source: 'crossref'
        }
      ];

      const educationRecords = await academicService.extractEducationHistory('John Doe', mockResults);

      expect(educationRecords.length).toBeGreaterThan(0);
      expect(educationRecords.some(record => 
        record.institution.includes('California Berkeley') || 
        record.institution.includes('Stanford')
      )).toBe(true);
      
      educationRecords.forEach(record => {
        expect(record.verified).toBe(false);
        expect(record.confidence).toBeGreaterThan(0);
        expect(record.source).toBe('academic_publications');
      });
    });

    it('should return empty array when no institutions found', async () => {
      const mockResults: AcademicSearchResult[] = [
        {
          id: '1',
          title: 'Research Paper',
          authors: ['John Doe'],
          year: 2023,
          venue: 'Generic Journal',
          citationCount: 10,
          url: 'https://example.com',
          snippet: 'Generic research without institutional affiliation',
          source: 'semantic_scholar'
        }
      ];

      const educationRecords = await academicService.extractEducationHistory('John Doe', mockResults);

      expect(educationRecords).toEqual([]);
    });
  });

  describe('convertToPublications', () => {
    it('should convert search results to publications', () => {
      const mockResults: AcademicSearchResult[] = [
        {
          id: '1',
          title: 'Machine Learning Paper',
          authors: ['John Doe', 'Jane Smith'],
          year: 2023,
          venue: 'Journal of AI',
          citationCount: 50,
          url: 'https://example.com',
          snippet: 'This paper discusses machine learning algorithms...',
          source: 'semantic_scholar'
        }
      ];

      const publications = academicService.convertToPublications(mockResults);

      expect(publications).toHaveLength(1);
      expect(publications[0]).toMatchObject({
        title: 'Machine Learning Paper',
        authors: ['John Doe', 'Jane Smith'],
        year: 2023,
        venue: 'Journal of AI',
        type: 'journal',
        citationCount: 50,
        url: 'https://example.com',
        abstract: 'This paper discusses machine learning algorithms...',
        source: 'semantic_scholar'
      });
      expect(publications[0]?.confidence).toBeGreaterThan(0);
    });

    it('should infer correct publication types', () => {
      const mockResults: AcademicSearchResult[] = [
        {
          id: '1',
          title: 'Conference Paper',
          authors: ['John Doe'],
          year: 2023,
          venue: 'Proceedings of ICML Conference',
          citationCount: 10,
          url: 'https://example.com',
          snippet: 'Conference paper abstract',
          source: 'semantic_scholar'
        },
        {
          id: '2',
          title: 'Patent Application',
          authors: ['John Doe'],
          year: 2022,
          venue: 'US Patent Office',
          citationCount: 0,
          url: 'https://example.com',
          snippet: 'Patent for new algorithm',
          source: 'crossref'
        }
      ];

      const publications = academicService.convertToPublications(mockResults);

      expect(publications[0]?.type).toBe('conference');
      expect(publications[1]?.type).toBe('patent');
    });
  });

  describe('getAcademicProfile', () => {
    it('should create comprehensive academic profile', async () => {
      const mockSemanticResults: AcademicSearchResult[] = [
        {
          id: '1',
          title: 'Machine Learning Research',
          authors: ['John Doe'],
          year: 2023,
          venue: 'Journal of AI',
          citationCount: 100,
          url: 'https://example.com',
          snippet: 'Research at MIT on machine learning algorithms',
          source: 'semantic_scholar'
        }
      ];

      const mockCrossRefResults: AcademicSearchResult[] = [
        {
          id: '2',
          title: 'Deep Learning Applications',
          authors: ['John Doe'],
          year: 2022,
          venue: 'Nature Machine Intelligence',
          citationCount: 75,
          url: 'https://example.com',
          snippet: 'Deep learning research at Stanford University',
          source: 'crossref'
        }
      ];

      // Mock the search methods
      jest.spyOn(academicService, 'searchSemanticScholar').mockResolvedValue(mockSemanticResults);
      jest.spyOn(academicService, 'searchCrossRef').mockResolvedValue(mockCrossRefResults);

      const profile = await academicService.getAcademicProfile('John Doe');

      expect(profile).not.toBeNull();
      expect(profile!.personName).toBe('John Doe');
      expect(profile!.publications).toHaveLength(2);
      expect(profile!.totalCitations).toBe(175);
      expect(profile!.hIndex).toBeGreaterThan(0);
      expect(profile!.verified).toBe(true);
      expect(profile!.sources).toContain('semantic_scholar');
      expect(profile!.sources).toContain('crossref');
    });

    it('should return null when no publications found', async () => {
      jest.spyOn(academicService, 'searchSemanticScholar').mockResolvedValue([]);
      jest.spyOn(academicService, 'searchCrossRef').mockResolvedValue([]);

      const profile = await academicService.getAcademicProfile('Unknown Person');

      expect(profile).toBeNull();
    });

    it('should handle errors gracefully', async () => {
      jest.spyOn(academicService, 'searchSemanticScholar').mockRejectedValue(new Error('API Error'));
      jest.spyOn(academicService, 'searchCrossRef').mockRejectedValue(new Error('API Error'));

      await expect(academicService.getAcademicProfile('John Doe')).rejects.toThrow();
    });
  });

  describe('confidence scoring', () => {
    it('should calculate higher confidence for well-cited papers', () => {
      const highCitationResult: AcademicSearchResult = {
        id: '1',
        title: 'Highly Cited Paper',
        authors: ['John Doe'],
        year: 2023,
        venue: 'Nature',
        citationCount: 500,
        url: 'https://example.com',
        snippet: 'Breakthrough research',
        source: 'semantic_scholar'
      };

      const lowCitationResult: AcademicSearchResult = {
        id: '2',
        title: 'Low Citation Paper',
        authors: ['John Doe'],
        year: 2023,
        venue: 'Unknown Journal',
        citationCount: 1,
        url: 'https://example.com',
        snippet: 'Basic research',
        source: 'semantic_scholar'
      };

      const highCitationPub = academicService.convertToPublications([highCitationResult])[0];
      const lowCitationPub = academicService.convertToPublications([lowCitationResult])[0];

      expect(highCitationPub?.confidence).toBeGreaterThan(lowCitationPub?.confidence || 0);
    });

    it('should assign higher confidence to more reliable sources', () => {
      const crossRefResult: AcademicSearchResult = {
        id: '1',
        title: 'CrossRef Paper',
        authors: ['John Doe'],
        year: 2023,
        venue: 'Journal',
        citationCount: 10,
        url: 'https://example.com',
        snippet: 'Research paper',
        source: 'crossref'
      };

      const semanticResult: AcademicSearchResult = {
        id: '2',
        title: 'Semantic Scholar Paper',
        authors: ['John Doe'],
        year: 2023,
        venue: 'Journal',
        citationCount: 10,
        url: 'https://example.com',
        snippet: 'Research paper',
        source: 'semantic_scholar'
      };

      const crossRefPub = academicService.convertToPublications([crossRefResult])[0];
      const semanticPub = academicService.convertToPublications([semanticResult])[0];

      expect(crossRefPub?.confidence).toBeGreaterThan(semanticPub?.confidence || 0);
    });
  });
});