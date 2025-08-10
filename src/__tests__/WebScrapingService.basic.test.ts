import { WebScrapingService } from '../services/WebScrapingService';

describe('WebScrapingService Basic Tests', () => {
  let service: WebScrapingService;

  beforeEach(() => {
    service = new WebScrapingService();
  });

  it('should create an instance', () => {
    expect(service).toBeDefined();
    expect(service).toBeInstanceOf(WebScrapingService);
  });

  it('should have initial stats', () => {
    const stats = service.getStats();
    expect(stats.totalRequests).toBe(0);
    expect(stats.successfulRequests).toBe(0);
    expect(stats.failedRequests).toBe(0);
  });

  it('should reset stats', () => {
    service.resetStats();
    const stats = service.getStats();
    expect(stats.totalRequests).toBe(0);
  });

  it('should have default media sources', () => {
    const sources = service.getMediaSources();
    expect(sources.length).toBeGreaterThan(0);
    expect(sources[0]).toHaveProperty('domain');
    expect(sources[0]).toHaveProperty('name');
    expect(sources[0]).toHaveProperty('reliability');
  });

  it('should allow adding new media sources', () => {
    const initialCount = service.getMediaSources().length;
    
    const newSource = {
      domain: 'test.com',
      name: 'Test Source',
      reliability: 0.8,
      crawlDelay: 1000,
      allowedPaths: ['/news/'],
      blockedPaths: ['/admin'],
      selectors: {
        title: 'h1',
        content: '.content'
      }
    };

    service.addMediaSource(newSource);
    
    const sources = service.getMediaSources();
    expect(sources.length).toBe(initialCount + 1);
    expect(sources).toContainEqual(newSource);
  });
});