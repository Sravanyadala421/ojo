import { WebScrapingService } from '../services/WebScrapingService';
import axios from 'axios';
import { ScrapingOptions } from '../types/scraping';

// Mock axios
jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

// Mock robots-parser
jest.mock('robots-parser', () => {
  return jest.fn(() => ({
    isAllowed: jest.fn().mockReturnValue(true)
  }));
});

// Helper function to create mock axios response
const createMockResponse = (data: any, status = 200, headers = {}) => ({
  status,
  statusText: 'OK',
  data,
  headers,
  config: {
    url: 'https://example.com',
    method: 'get',
    headers: {}
  }
} as any);

describe('WebScrapingService', () => {
  let service: WebScrapingService;

  beforeEach(() => {
    service = new WebScrapingService();
    jest.clearAllMocks();
  });

  describe('scrapeUrl', () => {
    it('should successfully scrape a URL and return structured content', async () => {
      const mockHtml = `
        <html>
          <head><title>Test Article</title></head>
          <body>
            <h1>Main Headline</h1>
            <article>
              <p>This is the main content of the article.</p>
              <p>It contains multiple paragraphs with useful information.</p>
            </article>
            <a href="/related-article">Related Article</a>
            <img src="/image.jpg" alt="Test Image" />
          </body>
        </html>
      `;

      mockedAxios.get.mockResolvedValueOnce(createMockResponse(mockHtml, 200, {
        'content-type': 'text/html',
        'last-modified': 'Wed, 21 Oct 2015 07:28:00 GMT'
      }));

      const result = await service.scrapeUrl('https://example.com/article');

      expect(result).toBeDefined();
      expect(result?.title).toBe('Test Article');
      expect(result?.content).toContain('This is the main content');
      expect(result?.links).toContain('https://example.com/related-article');
      expect(result?.images).toContain('https://example.com/image.jpg');
      expect(result?.metadata.statusCode).toBe(200);
      expect(result?.metadata.contentType).toBe('text/html');
    });

    it('should respect robots.txt when configured', async () => {
      const robotsParser = require('robots-parser');
      const mockRobots = {
        isAllowed: jest.fn().mockReturnValue(false)
      };
      robotsParser.mockReturnValue(mockRobots);

      mockedAxios.get.mockResolvedValueOnce(createMockResponse('User-agent: *\nDisallow: /private'));

      const result = await service.scrapeUrl('https://example.com/private/page');

      expect(result).toBeNull();
      expect(service.getStats().robotsViolations).toBe(1);
    });

    it('should handle HTTP errors gracefully', async () => {
      mockedAxios.get.mockRejectedValueOnce(new Error('Network error'));

      const result = await service.scrapeUrl('https://example.com/error');

      expect(result).toBeNull();
      expect(service.getStats().failedRequests).toBe(1);
    });

    it('should retry on failure when maxRetries is set', async () => {
      mockedAxios.get
        .mockRejectedValueOnce(new Error('First attempt failed'))
        .mockResolvedValueOnce(createMockResponse('<html><body>Success on retry</body></html>'));

      const options: ScrapingOptions = {
        maxRetries: 1,
        retryDelay: 100
      };

      const result = await service.scrapeUrl('https://example.com/retry', options);

      expect(result).toBeDefined();
      expect(result?.content).toContain('Success on retry');
      expect(mockedAxios.get).toHaveBeenCalledTimes(2);
    });

    it('should apply rate limiting', async () => {
      const mockHtml = '<html><body>Test content</body></html>';
      mockedAxios.get.mockResolvedValue(createMockResponse(mockHtml));

      // Make multiple requests to the same domain quickly
      const promises = [
        service.scrapeUrl('https://example.com/page1'),
        service.scrapeUrl('https://example.com/page2'),
        service.scrapeUrl('https://example.com/page3')
      ];

      await Promise.all(promises);

      // Should have recorded rate limit hits
      expect(service.getStats().rateLimitHits).toBeGreaterThan(0);
    });
  });

  describe('scrapeNewsAboutPerson', () => {
    it('should scrape news articles about a specific person', async () => {
      const mockHtml = `
        <html>
          <body>
            <h1>John Doe Wins Prestigious Award</h1>
            <article>
              <p>John Doe, a renowned scientist, has been awarded the Nobel Prize for his groundbreaking research.</p>
              <p>The award recognizes his significant contributions to the field of physics.</p>
            </article>
          </body>
        </html>
      `;

      mockedAxios.get.mockResolvedValue(createMockResponse(mockHtml));

      const articles = await service.scrapeNewsAboutPerson('John Doe');

      expect(articles).toBeDefined();
      expect(articles.length).toBeGreaterThan(0);
      
      const article = articles[0];
      expect(article.title).toContain('John Doe');
      expect(article.content).toContain('Nobel Prize');
      expect(article.relevanceScore).toBeGreaterThan(0);
      expect(article.mentions.length).toBeGreaterThan(0);
    });

    it('should extract achievements from article content', async () => {
      const mockHtml = `
        <html>
          <body>
            <h1>Jane Smith Receives Innovation Award</h1>
            <article>
              <p>Jane Smith received the Innovation Award for her work in artificial intelligence.</p>
              <p>She was also recognized with a patent for her novel algorithm.</p>
            </article>
          </body>
        </html>
      `;

      mockedAxios.get.mockResolvedValue(createMockResponse(mockHtml));

      const articles = await service.scrapeNewsAboutPerson('Jane Smith');

      expect(articles[0].achievements.length).toBeGreaterThan(0);
      expect(articles[0].achievements.some((achievement: string) => 
        achievement.toLowerCase().includes('award')
      )).toBe(true);
    });
  });

  describe('content extraction', () => {
    it('should extract structured data from HTML', async () => {
      const mockHtml = `
        <html>
          <body>
            <h1>Main Headline</h1>
            <h2>Subheading</h2>
            <p>First paragraph with content.</p>
            <p>Second paragraph with more information.</p>
            <blockquote>"This is a quote from someone important."</blockquote>
            <p>The event happened on January 15, 2024.</p>
            <p>She received an award for her outstanding achievement in science.</p>
          </body>
        </html>
      `;

      mockedAxios.get.mockResolvedValue(createMockResponse(mockHtml));

      const result = await service.scrapeUrl('https://example.com/structured');

      expect(result?.structured).toBeDefined();
      expect(result?.structured?.headlines).toContain('Main Headline');
      expect(result?.structured?.headlines).toContain('Subheading');
      expect(result?.structured?.paragraphs.length).toBeGreaterThan(0);
      expect(result?.structured?.quotes).toContain('"This is a quote from someone important."');
      expect(result?.structured?.dates).toContain('January 15, 2024');
      expect(result?.structured?.achievements.length).toBeGreaterThan(0);
    });

    it('should clean and normalize content', async () => {
      const mockHtml = `
        <html>
          <body>
            <p>This   has    multiple     spaces.</p>
            <p>

            This has empty lines.


            </p>
            <script>alert('malicious');</script>
            <style>.hidden { display: none; }</style>
          </body>
        </html>
      `;

      mockedAxios.get.mockResolvedValue(createMockResponse(mockHtml));

      const result = await service.scrapeUrl('https://example.com/messy');

      expect(result?.cleanedContent).not.toContain('alert');
      expect(result?.cleanedContent).not.toContain('display: none');
      expect(result?.cleanedContent).not.toMatch(/\s{2,}/); // No multiple spaces
    });
  });

  describe('statistics and monitoring', () => {
    it('should track scraping statistics', async () => {
      const mockHtml = '<html><body>Test</body></html>';
      mockedAxios.get.mockResolvedValue(createMockResponse(mockHtml));

      const initialStats = service.getStats();
      expect(initialStats.totalRequests).toBe(0);

      await service.scrapeUrl('https://example.com/stats');

      const updatedStats = service.getStats();
      expect(updatedStats.totalRequests).toBe(1);
      expect(updatedStats.successfulRequests).toBe(1);
      expect(updatedStats.bytesDownloaded).toBeGreaterThan(0);
      expect(updatedStats.averageResponseTime).toBeGreaterThan(0);
    });

    it('should reset statistics when requested', async () => {
      const mockHtml = '<html><body>Test</body></html>';
      mockedAxios.get.mockResolvedValue(createMockResponse(mockHtml));

      await service.scrapeUrl('https://example.com/reset');
      expect(service.getStats().totalRequests).toBe(1);

      service.resetStats();
      expect(service.getStats().totalRequests).toBe(0);
    });
  });

  describe('media source management', () => {
    it('should allow adding new media sources', () => {
      const newSource = {
        domain: 'example-news.com',
        name: 'Example News',
        reliability: 0.8,
        crawlDelay: 1500,
        allowedPaths: ['/news/', '/articles/'],
        blockedPaths: ['/admin'],
        selectors: {
          title: 'h1.title',
          content: '.article-body'
        }
      };

      const initialCount = service.getMediaSources().length;
      service.addMediaSource(newSource);
      
      expect(service.getMediaSources().length).toBe(initialCount + 1);
      expect(service.getMediaSources()).toContainEqual(newSource);
    });

    it('should return all configured media sources', () => {
      const sources = service.getMediaSources();
      
      expect(sources.length).toBeGreaterThan(0);
      expect(sources.every((source: any) => 
        source.domain && source.name && typeof source.reliability === 'number'
      )).toBe(true);
    });
  });

  describe('error handling', () => {
    it('should handle malformed URLs gracefully', async () => {
      const result = await service.scrapeUrl('not-a-valid-url');
      expect(result).toBeNull();
    });

    it('should handle timeout errors', async () => {
      mockedAxios.get.mockRejectedValueOnce(new Error('timeout of 10000ms exceeded'));

      const result = await service.scrapeUrl('https://slow-site.com/page');
      expect(result).toBeNull();
      expect(service.getStats().failedRequests).toBe(1);
    });

    it('should handle robots.txt fetch failures gracefully', async () => {
      mockedAxios.get
        .mockRejectedValueOnce(new Error('robots.txt not found'))
        .mockResolvedValueOnce(createMockResponse('<html><body>Content</body></html>'));

      const result = await service.scrapeUrl('https://no-robots.com/page');
      
      // Should still scrape the page even if robots.txt fails
      expect(result).toBeDefined();
    });
  });
});