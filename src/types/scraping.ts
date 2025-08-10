export interface RobotsRule {
  userAgent: string;
  disallow: string[];
  allow: string[];
  crawlDelay?: number;
  sitemapUrls?: string[];
}

export interface RobotsData {
  rules: RobotsRule[];
  sitemapUrls: string[];
  defaultCrawlDelay?: number;
}

export interface ScrapingOptions {
  respectRobots?: boolean;
  userAgent?: string;
  maxRetries?: number;
  retryDelay?: number;
  timeout?: number;
  rateLimit?: number; // requests per second
  maxConcurrent?: number;
  followRedirects?: boolean;
  maxRedirects?: number;
}

export interface ScrapedContent {
  url: string;
  title?: string;
  content: string;
  cleanedContent: string;
  metadata: {
    scrapedAt: Date;
    statusCode: number;
    contentType?: string;
    lastModified?: string;
    contentLength?: number;
    responseTime: number;
  };
  links: string[];
  images: string[];
  structured?: {
    headlines: string[];
    paragraphs: string[];
    quotes: string[];
    dates: string[];
    achievements: string[];
  };
}

export interface NewsArticle {
  url: string;
  title: string;
  content: string;
  publishedDate?: Date;
  author?: string;
  source: string;
  summary: string;
  relevanceScore: number;
  achievements: string[];
  mentions: PersonMention[];
}

export interface PersonMention {
  name: string;
  context: string;
  position: number;
  confidence: number;
  type: 'achievement' | 'career' | 'personal' | 'quote' | 'other';
}

export interface MediaSource {
  domain: string;
  name: string;
  reliability: number; // 0-1 scale
  crawlDelay: number;
  allowedPaths: string[];
  blockedPaths: string[];
  selectors: {
    title?: string;
    content?: string;
    author?: string;
    publishDate?: string;
    summary?: string;
  };
}

export interface ScrapingJob {
  id: string;
  urls: string[];
  personName: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  progress: number;
  results: ScrapedContent[];
  errors: ScrapingError[];
  startedAt?: Date;
  completedAt?: Date;
  options: ScrapingOptions;
}

export interface ScrapingError {
  url: string;
  error: string;
  statusCode?: number;
  timestamp: Date;
  retryCount: number;
}

export interface ContentExtractor {
  extractTitle(html: string): string | undefined;
  extractContent(html: string): string;
  extractMetadata(html: string): { [key: string]: string };
  extractLinks(html: string, baseUrl: string): string[];
  extractImages(html: string, baseUrl: string): string[];
  extractStructuredData(html: string): any;
}

export interface RateLimiter {
  canMakeRequest(domain: string): boolean;
  recordRequest(domain: string): void;
  getDelay(domain: string): number;
  reset(): void;
}

export interface ScrapingStats {
  totalRequests: number;
  successfulRequests: number;
  failedRequests: number;
  averageResponseTime: number;
  domainsScraped: number;
  robotsViolations: number;
  rateLimitHits: number;
  bytesDownloaded: number;
}