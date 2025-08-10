/**
 * Redis cache key structures and utilities for different data types
 * Provides consistent key naming and management across the application
 */

import crypto from 'crypto';

// Cache key prefixes for different data types
export const CACHE_PREFIXES = {
  PERSON: 'person',
  SEARCH: 'search',
  API: 'api',
  IMAGE: 'image',
  STATS: 'stats',
  SESSION: 'session',
  RATE_LIMIT: 'rate_limit',
  TRENDING: 'trending',
  POPULAR: 'popular'
} as const;

// Cache TTL values in seconds
export const CACHE_TTL = {
  PERSON_PROFILE: 24 * 60 * 60, // 24 hours
  SEARCH_RESULTS: 6 * 60 * 60,  // 6 hours
  API_RESPONSE: 12 * 60 * 60,   // 12 hours
  IMAGE_METADATA: 7 * 24 * 60 * 60, // 7 days
  STATS: 60 * 60,               // 1 hour
  SESSION: 30 * 60,             // 30 minutes
  RATE_LIMIT: 15 * 60,          // 15 minutes
  TRENDING: 60 * 60,            // 1 hour
  POPULAR: 4 * 60 * 60,         // 4 hours
  SHORT: 5 * 60,                // 5 minutes
  MEDIUM: 60 * 60,              // 1 hour
  LONG: 24 * 60 * 60            // 24 hours
} as const;

// Cache key generation utilities
export class CacheKeys {
  
  /**
   * Generate a person profile cache key
   */
  static person(identifier: string): string {
    const normalized = identifier.toLowerCase().trim();
    return `${CACHE_PREFIXES.PERSON}:${normalized}`;
  }
  
  /**
   * Generate a person profile by slug cache key
   */
  static personBySlug(slug: string): string {
    return `${CACHE_PREFIXES.PERSON}:slug:${slug}`;
  }
  
  /**
   * Generate a person profile by ID cache key
   */
  static personById(personId: string): string {
    return `${CACHE_PREFIXES.PERSON}:id:${personId}`;
  }
  
  /**
   * Generate a search results cache key
   */
  static search(query: string, filters?: Record<string, any>): string {
    const normalizedQuery = query.toLowerCase().trim().replace(/\s+/g, ' ');
    let key = `${CACHE_PREFIXES.SEARCH}:${normalizedQuery}`;
    
    if (filters && Object.keys(filters).length > 0) {
      const filterHash = this.hashObject(filters);
      key += `:${filterHash}`;
    }
    
    return key;
  }
  
  /**
   * Generate a user search history cache key
   */
  static userSearchHistory(userId: string): string {
    return `${CACHE_PREFIXES.SEARCH}:history:${userId}`;
  }
  
  /**
   * Generate an API response cache key
   */
  static apiResponse(endpoint: string, params?: Record<string, any>): string {
    let key = `${CACHE_PREFIXES.API}:${endpoint}`;
    
    if (params && Object.keys(params).length > 0) {
      const paramHash = this.hashObject(params);
      key += `:${paramHash}`;
    }
    
    return key;
  }
  
  /**
   * Generate a Wikipedia API cache key
   */
  static wikipediaApi(title: string, section?: string): string {
    let key = `${CACHE_PREFIXES.API}:wikipedia:${title}`;
    if (section) {
      key += `:${section}`;
    }
    return key;
  }
  
  /**
   * Generate a LinkedIn API cache key
   */
  static linkedinApi(profileId: string): string {
    return `${CACHE_PREFIXES.API}:linkedin:${profileId}`;
  }
  
  /**
   * Generate an image metadata cache key
   */
  static imageMetadata(imageUrl: string): string {
    const urlHash = this.hashString(imageUrl);
    return `${CACHE_PREFIXES.IMAGE}:metadata:${urlHash}`;
  }
  
  /**
   * Generate an image thumbnail cache key
   */
  static imageThumbnail(imageUrl: string, size: number): string {
    const urlHash = this.hashString(imageUrl);
    return `${CACHE_PREFIXES.IMAGE}:thumb:${size}:${urlHash}`;
  }
  
  /**
   * Generate a statistics cache key
   */
  static stats(type: string, period?: string): string {
    let key = `${CACHE_PREFIXES.STATS}:${type}`;
    if (period) {
      key += `:${period}`;
    }
    return key;
  }
  
  /**
   * Generate a user session cache key
   */
  static session(sessionId: string): string {
    return `${CACHE_PREFIXES.SESSION}:${sessionId}`;
  }
  
  /**
   * Generate a rate limiting cache key
   */
  static rateLimit(identifier: string, window: string): string {
    return `${CACHE_PREFIXES.RATE_LIMIT}:${identifier}:${window}`;
  }
  
  /**
   * Generate a trending searches cache key
   */
  static trendingSearches(period: 'hour' | 'day' | 'week' = 'day'): string {
    return `${CACHE_PREFIXES.TRENDING}:searches:${period}`;
  }
  
  /**
   * Generate a popular profiles cache key
   */
  static popularProfiles(period: 'hour' | 'day' | 'week' = 'day'): string {
    return `${CACHE_PREFIXES.POPULAR}:profiles:${period}`;
  }
  
  /**
   * Generate a user bookmarks cache key
   */
  static userBookmarks(userId: string): string {
    return `user:${userId}:bookmarks`;
  }
  
  /**
   * Generate a cache warming queue key
   */
  static warmingQueue(priority: 'high' | 'medium' | 'low' = 'medium'): string {
    return `warming:queue:${priority}`;
  }
  
  /**
   * Generate a cache invalidation pattern
   */
  static invalidationPattern(prefix: string, identifier?: string): string {
    if (identifier) {
      return `${prefix}:${identifier}*`;
    }
    return `${prefix}*`;
  }
  
  /**
   * Hash an object to create a consistent cache key suffix
   */
  private static hashObject(obj: Record<string, any>): string {
    const sortedKeys = Object.keys(obj).sort();
    const sortedObj = sortedKeys.reduce((result, key) => {
      result[key] = obj[key];
      return result;
    }, {} as Record<string, any>);
    
    return this.hashString(JSON.stringify(sortedObj));
  }
  
  /**
   * Hash a string to create a consistent identifier
   */
  private static hashString(str: string): string {
    return crypto.createHash('md5').update(str).digest('hex').substring(0, 8);
  }
  
  /**
   * Extract components from a cache key
   */
  static parseKey(key: string): {
    prefix: string;
    components: string[];
    identifier?: string;
  } {
    const parts = key.split(':');
    return {
      prefix: parts[0],
      components: parts.slice(1),
      identifier: parts[1]
    };
  }
  
  /**
   * Generate a batch key for multiple related items
   */
  static batch(prefix: string, identifiers: string[]): string {
    const batchHash = this.hashString(identifiers.sort().join(','));
    return `${prefix}:batch:${batchHash}`;
  }
  
  /**
   * Generate a lock key for preventing cache stampede
   */
  static lock(baseKey: string): string {
    return `lock:${baseKey}`;
  }
  
  /**
   * Generate a temporary key with timestamp
   */
  static temporary(prefix: string, identifier: string): string {
    const timestamp = Date.now();
    return `temp:${prefix}:${identifier}:${timestamp}`;
  }
}

// Cache key validation utilities
export class CacheKeyValidator {
  
  /**
   * Validate if a key follows the expected pattern
   */
  static isValid(key: string): boolean {
    // Check for valid characters (alphanumeric, colon, underscore, hyphen)
    const validPattern = /^[a-zA-Z0-9:_-]+$/;
    
    // Check length (Redis keys should be reasonable length)
    const maxLength = 250;
    
    return validPattern.test(key) && key.length <= maxLength && key.length > 0;
  }
  
  /**
   * Validate if a key has a known prefix
   */
  static hasValidPrefix(key: string): boolean {
    const prefix = key.split(':')[0];
    return Object.values(CACHE_PREFIXES).includes(prefix as any);
  }
  
  /**
   * Sanitize a key component
   */
  static sanitize(component: string): string {
    return component
      .toLowerCase()
      .trim()
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_|_$/g, '');
  }
}

// Cache expiration strategies
export class CacheExpiration {
  
  /**
   * Calculate TTL based on data type and access patterns
   */
  static calculateTTL(dataType: string, accessCount: number = 0, lastAccessed?: Date): number {
    let baseTTL = CACHE_TTL.MEDIUM;
    
    // Set base TTL based on data type
    switch (dataType) {
      case 'person':
        baseTTL = CACHE_TTL.PERSON_PROFILE;
        break;
      case 'search':
        baseTTL = CACHE_TTL.SEARCH_RESULTS;
        break;
      case 'api':
        baseTTL = CACHE_TTL.API_RESPONSE;
        break;
      case 'image':
        baseTTL = CACHE_TTL.IMAGE_METADATA;
        break;
      case 'stats':
        baseTTL = CACHE_TTL.STATS;
        break;
      default:
        baseTTL = CACHE_TTL.MEDIUM;
    }
    
    // Adjust TTL based on access patterns
    if (accessCount > 100) {
      baseTTL *= 2; // Double TTL for frequently accessed items
    } else if (accessCount < 5) {
      baseTTL *= 0.5; // Halve TTL for rarely accessed items
    }
    
    // Adjust based on recency
    if (lastAccessed) {
      const hoursSinceAccess = (Date.now() - lastAccessed.getTime()) / (1000 * 60 * 60);
      if (hoursSinceAccess > 24) {
        baseTTL *= 0.5; // Reduce TTL for stale items
      }
    }
    
    return Math.max(baseTTL, CACHE_TTL.SHORT); // Minimum TTL
  }
  
  /**
   * Get expiration time for cache warming
   */
  static getWarmingExpiration(frequency: 'hourly' | 'daily' | 'weekly'): Date {
    const now = new Date();
    switch (frequency) {
      case 'hourly':
        return new Date(now.getTime() + 60 * 60 * 1000);
      case 'daily':
        return new Date(now.getTime() + 24 * 60 * 60 * 1000);
      case 'weekly':
        return new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
      default:
        return new Date(now.getTime() + 24 * 60 * 60 * 1000);
    }
  }
}

// Export commonly used combinations
export const CommonCacheKeys = {
  // Person-related keys
  personProfile: (identifier: string) => CacheKeys.person(identifier),
  personBySlug: (slug: string) => CacheKeys.personBySlug(slug),
  
  // Search-related keys
  searchResults: (query: string, filters?: any) => CacheKeys.search(query, filters),
  trendingSearches: () => CacheKeys.trendingSearches(),
  
  // API-related keys
  wikipediaData: (title: string) => CacheKeys.wikipediaApi(title),
  
  // User-related keys
  userBookmarks: (userId: string) => CacheKeys.userBookmarks(userId),
  userSession: (sessionId: string) => CacheKeys.session(sessionId),
  
  // Statistics keys
  dailyStats: () => CacheKeys.stats('daily'),
  popularProfiles: () => CacheKeys.popularProfiles()
};