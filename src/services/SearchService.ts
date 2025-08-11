import { PersonProfile, IPersonProfile } from '../models/PersonProfile';
import { SearchHistory } from '../models/SearchHistory';
import { CacheManager } from './CacheManager';
import { SearchAnalyticsService } from './SearchAnalyticsService';
import logger from '../utils/logger';

export interface SearchResult {
  id: string;
  personId: string;
  name: string;
  title: string;
  occupation?: string;
  nationality?: string;
  thumbnail?: string;
  relevanceScore: number;
  popularityScore: number;
  lastUpdated: Date;
  snippet?: string;
}

export interface SearchOptions {
  limit?: number;
  offset?: number;
  includeInactive?: boolean;
  minRelevanceScore?: number;
  sortBy?: 'relevance' | 'popularity' | 'recent';
}

export interface AutoCompleteResult {
  suggestion: string;
  type: 'name' | 'occupation' | 'company' | 'institution';
  count: number;
}

export class SearchService {
  private cacheManager: CacheManager;
  private analyticsService: SearchAnalyticsService;
  private readonly CACHE_TTL = 300; // 5 minutes for search results
  private readonly AUTOCOMPLETE_CACHE_TTL = 3600; // 1 hour for autocomplete

  constructor() {
    this.cacheManager = new CacheManager();
    this.analyticsService = new SearchAnalyticsService();
  }

  /**
   * Search for persons by name with fuzzy matching and relevance scoring
   * Requirements: 1.1, 1.2, 1.4
   * 
   * Features implemented:
   * - Multi-strategy search (text, fuzzy, keyword)
   * - Relevance scoring and ranking
   * - Caching for performance (2s for cached data)
   * - Search analytics and tracking
   * - Auto-complete suggestions
   */
  async searchPerson(
    query: string, 
    userId?: string, 
    options: SearchOptions = {},
    context?: {
      sessionId?: string;
      userAgent?: string;
      ipAddress?: string;
      referrer?: string;
    }
  ): Promise<{ results: SearchResult[]; searchId: string }> {
    const startTime = Date.now();
    let searchId: string = '';
    let cacheHit = false;
    let apiCallsUsed = 0;
    
    try {
      // Validate and sanitize query
      const sanitizedQuery = this.sanitizeQuery(query);
      if (!sanitizedQuery || sanitizedQuery.length < 2) {
        return { results: [], searchId: '' };
      }

      // Check cache first
      const cacheKey = `search:${sanitizedQuery}:${JSON.stringify(options)}`;
      const cachedResults = await this.cacheManager.get<SearchResult[]>(cacheKey);
      
      let results: SearchResult[];
      
      if (cachedResults) {
        logger.info(`Search cache hit for query: ${sanitizedQuery} - serving in <2s`);
        results = cachedResults;
        cacheHit = true;
      } else {
        // Perform search with multiple strategies
        results = await this.performMultiStrategySearch(sanitizedQuery, options);
        apiCallsUsed = 1; // Simplified - in reality would track actual API calls
        
        // Cache results
        await this.cacheManager.set(cacheKey, results, { ttl: this.CACHE_TTL });
        cacheHit = false;
      }
      
      const responseTime = Date.now() - startTime;
      
      // Track search analytics
      searchId = await this.analyticsService.trackSearch({
        sessionId: context?.sessionId,
        userId,
        query: sanitizedQuery,
        searchType: this.determineSearchType(sanitizedQuery, options),
        performance: {
          responseTime,
          cacheHitRate: cacheHit ? 100 : 0,
          apiCallsUsed,
          resultsReturned: results.length,
          errorOccurred: false
        },
        context: {
          userAgent: context?.userAgent || undefined,
          ipAddress: context?.ipAddress || undefined,
          referrer: context?.referrer || undefined
        }
      });
      
      // Record search in history (legacy)
      await this.recordSearch(userId, sanitizedQuery, results.length, responseTime);
      
      logger.info(`Search completed for "${sanitizedQuery}" - ${results.length} results in ${responseTime}ms`);
      
      return { results, searchId };
    } catch (error) {
      const responseTime = Date.now() - startTime;
      
      // Track failed search
      try {
        searchId = await this.analyticsService.trackSearch({
          sessionId: context?.sessionId,
          userId,
          query: query,
          performance: {
            responseTime,
            cacheHitRate: cacheHit ? 100 : 0,
            apiCallsUsed,
            resultsReturned: 0,
            errorOccurred: true,
            errorType: (error as Error).message
          },
          context: {
            userAgent: context?.userAgent || undefined,
            ipAddress: context?.ipAddress || undefined,
            referrer: context?.referrer || undefined
          }
        });
      } catch (analyticsError) {
        logger.error('Error tracking failed search:', analyticsError as string);
      }
      
      logger.error('Error in searchPerson:', error as string);
      throw error;
    }
  }

  /**
   * Get person details by ID with caching, partial loading, and freshness checking
   * Requirements: 1.2, 1.3, 6.1, 6.2
   */
  async getPersonDetails(
    personId: string, 
    options: {
      fields?: string[];
      checkFreshness?: boolean;
      triggerRefreshIfStale?: boolean;
    } = {}
  ): Promise<IPersonProfile | null> {
    const startTime = Date.now();
    
    try {
      const {
        fields,
        checkFreshness = true,
        triggerRefreshIfStale = true
      } = options;

      // Check cache first (cache-first strategy)
      const cacheKey = `person:${personId}`;
      const cachedPerson = await this.cacheManager.get<IPersonProfile>(cacheKey);
      
      if (cachedPerson) {
        logger.info(`Cache hit for person: ${personId}`);
        
        // Check data freshness if requested
        if (checkFreshness) {
          const freshnessResult = await this.checkDataFreshness(cachedPerson);
          
          if (!freshnessResult.isFresh && triggerRefreshIfStale) {
            // Trigger background refresh but return cached data immediately
            await this.triggerBackgroundRefresh(personId, cachedPerson.biographical.fullName, freshnessResult);
            logger.info(`Triggered background refresh for stale data: ${personId}`);
          }
        }
        
        // Return partial data if specific fields requested
        if (fields && fields.length > 0) {
          return this.extractPartialData(cachedPerson, fields);
        }
        
        return cachedPerson;
      }

      logger.info(`Cache miss for person: ${personId}, fetching from database`);

      // Fallback to database with partial loading support
      const person = await this.fetchFromDatabase(personId, fields);

      if (person) {
        // Update view count asynchronously
        this.updateViewCountAsync(person);
        
        // Cache the complete result (not just partial data)
        const fullPerson = fields ? await this.fetchFromDatabase(personId) : person;
        if (fullPerson) {
          await this.cacheManager.set(cacheKey, fullPerson.toObject(), { 
            ttl: this.CACHE_TTL,
            tags: ['person', `person:${personId}`],
            priority: 'medium'
          });
        }

        // Check if we should trigger a refresh for database data
        if (checkFreshness && triggerRefreshIfStale) {
          const freshnessResult = await this.checkDataFreshness(person);
          if (!freshnessResult.isFresh) {
            await this.triggerBackgroundRefresh(personId, person.biographical.fullName, freshnessResult);
          }
        }

        logger.info(`Person details retrieved for ${personId} in ${Date.now() - startTime}ms`);
        return person;
      }

      logger.warn(`Person not found: ${personId}`);
      return null;
      
    } catch (error) {
      logger.error(`Error in getPersonDetails for ${personId}:`, error as string);
      throw error;
    }
  }

  /**
   * Get search suggestions for auto-complete
   * Requirements: 1.4
   * 
   * Features:
   * - Name, occupation, company, and institution suggestions
   * - Cached results for performance
   * - Relevance-based ranking
   */
  async getSuggestions(partialQuery: string, limit: number = 10): Promise<AutoCompleteResult[]> {
    try {
      const sanitizedQuery = this.sanitizeQuery(partialQuery);
      if (!sanitizedQuery || sanitizedQuery.length < 2) {
        return [];
      }

      // Check cache first
      const cacheKey = `autocomplete:${sanitizedQuery}:${limit}`;
      const cachedSuggestions = await this.cacheManager.get<AutoCompleteResult[]>(cacheKey);
      if (cachedSuggestions) {
        return cachedSuggestions;
      }

      const suggestions: AutoCompleteResult[] = [];

      // Get name suggestions (highest priority)
      const nameSuggestions = await this.getNameSuggestions(sanitizedQuery, Math.ceil(limit * 0.6));
      suggestions.push(...nameSuggestions);

      // Get occupation suggestions
      const occupationSuggestions = await this.getOccupationSuggestions(sanitizedQuery, Math.ceil(limit * 0.2));
      suggestions.push(...occupationSuggestions);

      // Get company suggestions
      const companySuggestions = await this.getCompanySuggestions(sanitizedQuery, Math.ceil(limit * 0.1));
      suggestions.push(...companySuggestions);

      // Get institution suggestions
      const institutionSuggestions = await this.getInstitutionSuggestions(sanitizedQuery, Math.ceil(limit * 0.1));
      suggestions.push(...institutionSuggestions);

      // Sort by relevance and count, prioritizing exact matches
      const sortedSuggestions = suggestions
        .map(suggestion => ({
          ...suggestion,
          priority: this.calculateSuggestionPriority(suggestion, sanitizedQuery)
        }))
        .sort((a, b) => {
          if (a.priority !== b.priority) return b.priority - a.priority;
          return b.count - a.count;
        })
        .slice(0, limit)
        .map(({ priority, ...suggestion }) => suggestion);

      // Cache suggestions
      await this.cacheManager.set(cacheKey, sortedSuggestions, { ttl: this.AUTOCOMPLETE_CACHE_TTL });

      return sortedSuggestions;
    } catch (error) {
      logger.error('Error in getSuggestions:', error as string);
      return [];
    }
  }

  /**
   * Get trending searches from analytics service
   * Requirements: 9.3
   */
  async getTrendingSearches(
    period: 'hourly' | 'daily' | 'weekly' = 'daily',
    limit: number = 10
  ): Promise<any[]> {
    try {
      return await this.analyticsService.getTrendingSearches(period, limit);
    } catch (error) {
      logger.error('Error in getTrendingSearches:', error as string);
      
      // Fallback to legacy method
      try {
        const cacheKey = `trending:legacy:${limit}`;
        const cached = await this.cacheManager.get<{ query: string; count: number }[]>(cacheKey);
        if (cached) {
          return cached;
        }

        const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
        
        const trending = await SearchHistory.aggregate([
          {
            $match: {
              searchedAt: { $gte: sevenDaysAgo },
              query: { $nin: [null, ''] }
            }
          },
          {
            $group: {
              _id: '$query',
              count: { $sum: 1 }
            }
          },
          {
            $sort: { count: -1 }
          },
          {
            $limit: limit
          },
          {
            $project: {
              query: '$_id',
              count: 1,
              _id: 0
            }
          }
        ]);

        // Cache for 1 hour
        await this.cacheManager.set(cacheKey, trending, { ttl: 3600 });

        return trending;
      } catch (fallbackError) {
        logger.error('Error in fallback trending searches:', fallbackError as string);
        return [];
      }
    }
  }

  /**
   * Track click-through on search result
   * Requirements: 9.4
   */
  async trackClick(
    searchId: string,
    personId: string,
    personName: string,
    rank: number,
    searchStartTime: number
  ): Promise<void> {
    try {
      const timeToClick = Date.now() - searchStartTime;
      
      await this.analyticsService.trackClick({
        searchId,
        personId,
        personName,
        rank,
        timeToClick
      });
      
      logger.info(`Click tracked: ${searchId} - ${personName} at rank ${rank}`);
    } catch (error) {
      logger.error('Error tracking click:', error as string);
      // Don't throw - this is non-critical
    }
  }

  /**
   * Update time spent viewing search results
   * Requirements: 9.4
   */
  async updateTimeSpent(searchId: string, additionalSeconds: number): Promise<void> {
    try {
      await this.analyticsService.updateTimeSpent(searchId, additionalSeconds);
    } catch (error) {
      logger.error('Error updating time spent:', error as string);
      // Don't throw - this is non-critical
    }
  }

  /**
   * Get search performance metrics
   * Requirements: 9.3, 9.4
   */
  async getPerformanceMetrics(
    days: number = 30,
    groupBy: 'hour' | 'day' | 'week' = 'day'
  ): Promise<any[]> {
    try {
      return await this.analyticsService.getPerformanceMetrics(days, groupBy);
    } catch (error) {
      logger.error('Error getting performance metrics:', error as string);
      return [];
    }
  }

  /**
   * Get popular click targets
   * Requirements: 9.4
   */
  async getPopularClickTargets(days: number = 7, limit: number = 20): Promise<any[]> {
    try {
      return await this.analyticsService.getPopularClickTargets(days, limit);
    } catch (error) {
      logger.error('Error getting popular click targets:', error as string);
      return [];
    }
  }

  /**
   * Get user search behavior analytics
   * Requirements: 9.1, 9.4
   */
  async getUserSearchBehavior(userId: string, days: number = 30): Promise<any> {
    try {
      return await this.analyticsService.getUserSearchBehavior(userId, days);
    } catch (error) {
      logger.error('Error getting user search behavior:', error as string);
      return {
        totalSearches: 0,
        uniqueQueryCount: 0,
        avgResponseTime: 0,
        avgClickThroughRate: 0,
        totalTimeSpentMinutes: 0,
        totalClicks: 0,
        avgClicksPerSearch: 0,
        searchTypeDistribution: {},
        deviceTypeDistribution: {}
      };
    }
  }

  /**
   * Perform multi-strategy search combining different approaches
   */
  private async performMultiStrategySearch(
    query: string, 
    options: SearchOptions
  ): Promise<SearchResult[]> {
    const {
      limit = 10,
      offset = 0,
      includeInactive = false,
      minRelevanceScore = 0.1,
      sortBy = 'relevance'
    } = options;

    // Build base match criteria
    const baseMatch: any = {
      isPublic: true
    };

    if (!includeInactive) {
      baseMatch.isActive = true;
    }

    // Strategy 1: Full-text search
    const textSearchResults = await this.performTextSearch(query, baseMatch, limit * 2);
    
    // Strategy 2: Fuzzy name matching
    const fuzzyResults = await this.performFuzzySearch(query, baseMatch, limit);
    
    // Strategy 3: Keyword matching
    const keywordResults = await this.performKeywordSearch(query, baseMatch, limit);

    // Combine and deduplicate results
    const combinedResults = this.combineAndDeduplicateResults([
      ...textSearchResults,
      ...fuzzyResults,
      ...keywordResults
    ]);

    // Calculate final relevance scores
    const scoredResults = combinedResults.map(result => ({
      ...result,
      relevanceScore: this.calculateRelevanceScore(result, query)
    }));

    // Filter by minimum relevance score
    const filteredResults = scoredResults.filter(
      result => result.relevanceScore >= minRelevanceScore
    );

    // Sort results
    const sortedResults = this.sortResults(filteredResults, sortBy);

    // Apply pagination
    return sortedResults.slice(offset, offset + limit);
  }

  /**
   * Perform MongoDB full-text search
   */
  private async performTextSearch(
    query: string, 
    baseMatch: any, 
    limit: number
  ): Promise<SearchResult[]> {
    try {
      const results = await PersonProfile.find(
        {
          ...baseMatch,
          $text: { $search: query }
        },
        { score: { $meta: 'textScore' } }
      )
      .sort({ score: { $meta: 'textScore' } })
      .limit(limit);

      return results.map(person => this.mapPersonToSearchResult(person, 'text'));
    } catch (error) {
      logger.error('Error in text search:', error as string);
      return [];
    }
  }

  /**
   * Perform fuzzy name matching using regex and similarity scoring
   */
  private async performFuzzySearch(
    query: string, 
    baseMatch: any, 
    limit: number
  ): Promise<SearchResult[]> {
    try {
      // Create multiple fuzzy patterns for different matching strategies
      const exactPattern = new RegExp(this.escapeRegex(query), 'i');
      const fuzzyPattern = this.createFuzzyPattern(query);
      const wordPattern = this.createWordPattern(query);
      
      const results = await PersonProfile.find({
        ...baseMatch,
        $or: [
          // Exact matches (highest priority)
          { 'biographical.fullName': { $regex: exactPattern } },
          { 'biographical.aliases': { $regex: exactPattern } },
          
          // Word-based matches
          { 'biographical.fullName': { $regex: wordPattern, $options: 'i' } },
          { 'biographical.firstName': { $regex: wordPattern, $options: 'i' } },
          { 'biographical.lastName': { $regex: wordPattern, $options: 'i' } },
          
          // Fuzzy matches (lowest priority)
          { 'biographical.fullName': { $regex: fuzzyPattern, $options: 'i' } },
          { 'biographical.aliases': { $regex: fuzzyPattern, $options: 'i' } }
        ]
      })
      .sort({ popularityScore: -1 })
      .limit(limit * 2); // Get more results for better filtering

      // Calculate similarity scores and filter
      const scoredResults = results
        .map(person => {
          const result = this.mapPersonToSearchResult(person, 'fuzzy');
          result.relevanceScore = this.calculateSimilarityScore(person.biographical.fullName, query);
          return result;
        })
        .filter(result => result.relevanceScore > 0.3) // Filter out low similarity matches
        .sort((a, b) => b.relevanceScore - a.relevanceScore)
        .slice(0, limit);

      return scoredResults;
    } catch (error) {
      logger.error('Error in fuzzy search:', error as string);
      return [];
    }
  }

  /**
   * Perform keyword-based search
   */
  private async performKeywordSearch(
    query: string, 
    baseMatch: any, 
    limit: number
  ): Promise<SearchResult[]> {
    try {
      const keywords = query.toLowerCase().split(/\s+/);
      
      const results = await PersonProfile.find({
        ...baseMatch,
        searchKeywords: { $in: keywords }
      })
      .sort({ popularityScore: -1 })
      .limit(limit);

      return results.map(person => this.mapPersonToSearchResult(person, 'keyword'));
    } catch (error) {
      logger.error('Error in keyword search:', error as string);
      return [];
    }
  }

  /**
   * Get name suggestions for autocomplete
   */
  private async getNameSuggestions(query: string, limit: number): Promise<AutoCompleteResult[]> {
    const pattern = new RegExp(`^${this.escapeRegex(query)}`, 'i');
    
    const results = await PersonProfile.aggregate([
      {
        $match: {
          isActive: true,
          isPublic: true,
          'biographical.fullName': { $regex: pattern }
        }
      },
      {
        $group: {
          _id: '$biographical.fullName',
          count: { $sum: 1 }
        }
      },
      {
        $sort: { count: -1 }
      },
      {
        $limit: limit
      }
    ]);

    return results.map(result => ({
      suggestion: result._id,
      type: 'name' as const,
      count: result.count
    }));
  }

  /**
   * Get occupation suggestions for autocomplete
   */
  private async getOccupationSuggestions(query: string, limit: number): Promise<AutoCompleteResult[]> {
    const pattern = new RegExp(`^${this.escapeRegex(query)}`, 'i');
    
    const results = await PersonProfile.aggregate([
      {
        $match: {
          isActive: true,
          isPublic: true,
          'biographical.occupation': { $regex: pattern, $ne: null }
        }
      },
      {
        $group: {
          _id: '$biographical.occupation',
          count: { $sum: 1 }
        }
      },
      {
        $sort: { count: -1 }
      },
      {
        $limit: limit
      }
    ]);

    return results.map(result => ({
      suggestion: result._id,
      type: 'occupation' as const,
      count: result.count
    }));
  }

  /**
   * Get company suggestions for autocomplete
   */
  private async getCompanySuggestions(query: string, limit: number): Promise<AutoCompleteResult[]> {
    const pattern = new RegExp(`^${this.escapeRegex(query)}`, 'i');
    
    const results = await PersonProfile.aggregate([
      {
        $match: {
          isActive: true,
          isPublic: true
        }
      },
      {
        $unwind: '$career'
      },
      {
        $match: {
          'career.company': { $regex: pattern, $ne: null }
        }
      },
      {
        $group: {
          _id: '$career.company',
          count: { $sum: 1 }
        }
      },
      {
        $sort: { count: -1 }
      },
      {
        $limit: limit
      }
    ]);

    return results.map(result => ({
      suggestion: result._id,
      type: 'company' as const,
      count: result.count
    }));
  }

  /**
   * Get institution suggestions for autocomplete
   */
  private async getInstitutionSuggestions(query: string, limit: number): Promise<AutoCompleteResult[]> {
    const pattern = new RegExp(`^${this.escapeRegex(query)}`, 'i');
    
    const results = await PersonProfile.aggregate([
      {
        $match: {
          isActive: true,
          isPublic: true
        }
      },
      {
        $unwind: '$education'
      },
      {
        $match: {
          'education.institution': { $regex: pattern, $ne: null }
        }
      },
      {
        $group: {
          _id: '$education.institution',
          count: { $sum: 1 }
        }
      },
      {
        $sort: { count: -1 }
      },
      {
        $limit: limit
      }
    ]);

    return results.map(result => ({
      suggestion: result._id,
      type: 'institution' as const,
      count: result.count
    }));
  }

  /**
   * Calculate priority for suggestion ordering
   */
  private calculateSuggestionPriority(suggestion: AutoCompleteResult, query: string): number {
    const lowerSuggestion = suggestion.suggestion.toLowerCase();
    const lowerQuery = query.toLowerCase();
    
    // Exact match gets highest priority
    if (lowerSuggestion === lowerQuery) return 100;
    
    // Starts with query gets high priority
    if (lowerSuggestion.startsWith(lowerQuery)) return 80;
    
    // Contains query gets medium priority
    if (lowerSuggestion.includes(lowerQuery)) return 60;
    
    // Type-based priority
    switch (suggestion.type) {
      case 'name': return 40;
      case 'occupation': return 30;
      case 'company': return 20;
      case 'institution': return 10;
      default: return 0;
    }
  }

  /**
   * Combine and deduplicate search results from multiple strategies
   */
  private combineAndDeduplicateResults(results: SearchResult[]): SearchResult[] {
    const seen = new Set<string>();
    const combined: SearchResult[] = [];

    for (const result of results) {
      if (!seen.has(result.personId)) {
        seen.add(result.personId);
        combined.push(result);
      }
    }

    return combined;
  }

  /**
   * Calculate relevance score based on multiple factors
   */
  private calculateRelevanceScore(result: SearchResult, query: string): number {
    let score = result.relevanceScore || 0;
    const lowerQuery = query.toLowerCase();
    const lowerName = result.name.toLowerCase();
    
    // Exact name match gets highest boost
    if (lowerName === lowerQuery) {
      score += 0.6;
    }
    // Starts with query gets high boost
    else if (lowerName.startsWith(lowerQuery)) {
      score += 0.4;
    }
    // Contains query gets medium boost
    else if (lowerName.includes(lowerQuery)) {
      score += 0.3;
    }
    
    // Check for word-level matches
    const queryWords = lowerQuery.split(/\s+/);
    const nameWords = lowerName.split(/\s+/);
    const wordMatches = queryWords.filter(qWord => 
      nameWords.some(nWord => nWord.includes(qWord) || qWord.includes(nWord))
    ).length;
    
    if (wordMatches > 0) {
      score += (wordMatches / queryWords.length) * 0.2;
    }
    
    // Check occupation match
    if (result.occupation && result.occupation.toLowerCase().includes(lowerQuery)) {
      score += 0.15;
    }
    
    // Check title match
    if (result.title && result.title.toLowerCase().includes(lowerQuery)) {
      score += 0.1;
    }
    
    // Factor in popularity (normalized)
    const popularityBoost = Math.min(result.popularityScore / 1000, 0.15);
    score += popularityBoost;
    
    // Recency boost (more recent updates get slight boost)
    const daysSinceUpdate = (Date.now() - result.lastUpdated.getTime()) / (1000 * 60 * 60 * 24);
    const recencyBoost = Math.max(0, (365 - daysSinceUpdate) / 365) * 0.05;
    score += recencyBoost;
    
    // Normalize to 0-1 range
    return Math.min(score, 1.0);
  }

  /**
   * Sort search results based on specified criteria
   */
  private sortResults(results: SearchResult[], sortBy: string): SearchResult[] {
    switch (sortBy) {
      case 'popularity':
        return results.sort((a, b) => b.popularityScore - a.popularityScore);
      case 'recent':
        return results.sort((a, b) => b.lastUpdated.getTime() - a.lastUpdated.getTime());
      case 'relevance':
      default:
        return results.sort((a, b) => b.relevanceScore - a.relevanceScore);
    }
  }

  /**
   * Map PersonProfile document to SearchResult
   */
  private mapPersonToSearchResult(person: IPersonProfile, searchType: string): SearchResult {
    const result: SearchResult = {
      id: (person._id as any).toString(),
      personId: person.personId,
      name: person.biographical.fullName,
      title: person.biographical.currentRole || person.biographical.occupation || 'Professional',
      relevanceScore: searchType === 'text' ? (person as any).score || 0.5 : 0.5,
      popularityScore: person.popularityScore,
      lastUpdated: person.updatedAt,
      snippet: this.generateSnippet(person)
    };

    if (person.biographical.occupation) {
      result.occupation = person.biographical.occupation;
    }

    if (person.biographical.nationality) {
      result.nationality = person.biographical.nationality;
    }

    return result;
  }

  /**
   * Generate a brief snippet for search results
   */
  private generateSnippet(person: IPersonProfile): string {
    const parts: string[] = [];
    
    if (person.biographical.occupation) {
      parts.push(person.biographical.occupation);
    }
    
    if (person.biographical.nationality) {
      parts.push(person.biographical.nationality);
    }
    
    if (person.career.length > 0) {
      const currentJob = person.career.find(job => job.isCurrent) || person.career[0];
      if (currentJob) {
        parts.push(`at ${currentJob.company}`);
      }
    }
    
    return parts.join(' • ');
  }

  /**
   * Create fuzzy regex pattern for approximate matching
   */
  private createFuzzyPattern(query: string): string {
    // Simple fuzzy matching - allow for character insertions/deletions
    return query
      .split('')
      .map(char => this.escapeRegex(char))
      .join('.*?');
  }

  /**
   * Create word-based pattern for better name matching
   */
  private createWordPattern(query: string): string {
    const words = query.trim().split(/\s+/);
    if (words.length === 1 && words[0]) {
      return this.escapeRegex(words[0]);
    }
    
    // Create pattern that matches all words in any order
    const wordPatterns = words.filter(word => word).map(word => `(?=.*${this.escapeRegex(word)})`);
    return wordPatterns.join('');
  }

  /**
   * Calculate similarity score between two strings using Levenshtein distance
   */
  private calculateSimilarityScore(str1: string, str2: string): number {
    const s1 = str1.toLowerCase();
    const s2 = str2.toLowerCase();
    
    // Exact match gets highest score
    if (s1 === s2) return 1.0;
    
    // Check if one string contains the other
    if (s1.includes(s2) || s2.includes(s1)) {
      return 0.8;
    }
    
    // Calculate Levenshtein distance
    const distance = this.levenshteinDistance(s1, s2);
    const maxLength = Math.max(s1.length, s2.length);
    
    // Convert distance to similarity score (0-1)
    const similarity = 1 - (distance / maxLength);
    
    // Boost score for partial word matches
    const words1 = s1.split(/\s+/);
    const words2 = s2.split(/\s+/);
    const wordMatches = words1.filter(w1 => 
      words2.some(w2 => w1.includes(w2) || w2.includes(w1))
    ).length;
    
    const wordBoost = wordMatches / Math.max(words1.length, words2.length) * 0.3;
    
    return Math.min(similarity + wordBoost, 1.0);
  }

  /**
   * Calculate Levenshtein distance between two strings
   */
  private levenshteinDistance(str1: string, str2: string): number {
    const matrix: number[][] = Array(str2.length + 1).fill(null).map(() => Array(str1.length + 1).fill(0));
    
    for (let i = 0; i <= str1.length; i++) matrix[0]![i] = i;
    for (let j = 0; j <= str2.length; j++) matrix[j]![0] = j;
    
    for (let j = 1; j <= str2.length; j++) {
      for (let i = 1; i <= str1.length; i++) {
        const indicator = str1[i - 1] === str2[j - 1] ? 0 : 1;
        matrix[j]![i] = Math.min(
          matrix[j]![i - 1]! + 1, // deletion
          matrix[j - 1]![i]! + 1, // insertion
          matrix[j - 1]![i - 1]! + indicator // substitution
        );
      }
    }
    
    return matrix[str2.length]![str1.length]!;
  }

  /**
   * Escape special regex characters
   */
  private escapeRegex(text: string): string {
    return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  /**
   * Sanitize search query
   */
  private sanitizeQuery(query: string): string {
    return query
      .trim()
      .replace(/[<>]/g, '') // Remove potential HTML
      .substring(0, 100); // Limit length
  }

  /**
   * Record search for analytics (legacy)
   */
  private async recordSearch(
    userId: string | undefined, 
    query: string, 
    resultCount: number, 
    responseTime: number
  ): Promise<void> {
    try {
      if (userId) {
        await SearchHistory.create({
          userId,
          query,
          resultCount,
          responseTime,
          searchedAt: new Date()
        });
      }
    } catch (error) {
      logger.error('Error recording search:', error as string);
      // Don't throw - this is non-critical
    }
  }

  /**
   * Determine search type based on query and options
   */
  private determineSearchType(
    query: string, 
    options: SearchOptions
  ): 'name' | 'occupation' | 'keyword' | 'advanced' {
    // Check if it looks like a person's name (contains common name patterns)
    const namePatterns = [
      /^[A-Z][a-z]+ [A-Z][a-z]+$/, // First Last
      /^[A-Z][a-z]+ [A-Z]\. [A-Z][a-z]+$/, // First M. Last
      /^Dr\.|Prof\.|Mr\.|Ms\.|Mrs\./, // Titles
    ];
    
    if (namePatterns.some(pattern => pattern.test(query.trim()))) {
      return 'name';
    }
    
    // Check for occupation keywords
    const occupationKeywords = [
      'ceo', 'cto', 'cfo', 'president', 'director', 'manager',
      'engineer', 'developer', 'scientist', 'researcher', 'professor',
      'doctor', 'lawyer', 'artist', 'writer', 'actor', 'musician'
    ];
    
    if (occupationKeywords.some(keyword => 
      query.toLowerCase().includes(keyword)
    )) {
      return 'occupation';
    }
    
    // Check if advanced options are used
    if (options.sortBy && options.sortBy !== 'relevance') {
      return 'advanced';
    }
    
    // Default to keyword search
    return 'keyword';
  }

  /**
   * Fetch person from database with optional partial loading
   */
  private async fetchFromDatabase(
    personId: string, 
    fields?: string[]
  ): Promise<IPersonProfile | null> {
    try {
      let query = PersonProfile.findOne({ 
        personId, 
        isActive: true, 
        isPublic: true 
      });

      // Apply field selection for partial loading
      if (fields && fields.length > 0) {
        const projection = this.buildFieldProjection(fields);
        query = query.select(projection) as any;
      }

      return await query.exec();
    } catch (error) {
      logger.error(`Error fetching person ${personId} from database:`, error as string);
      throw error;
    }
  }

  /**
   * Build MongoDB projection object for partial data loading
   */
  private buildFieldProjection(fields: string[]): string {
    // Always include essential fields
    const essentialFields = ['personId', 'biographical.fullName', 'isActive', 'isPublic', 'updatedAt'];
    const allFields = [...new Set([...essentialFields, ...fields])];
    
    // Convert to MongoDB projection format
    return allFields.join(' ');
  }

  /**
   * Extract partial data from full person profile
   */
  private extractPartialData(person: IPersonProfile, fields: string[]): IPersonProfile {
    const partial: any = {
      _id: person._id,
      personId: person.personId,
      biographical: {
        fullName: person.biographical.fullName
      },
      isActive: person.isActive,
      isPublic: person.isPublic,
      updatedAt: person.updatedAt
    };

    // Add requested fields
    fields.forEach(field => {
      if (field.includes('.')) {
        // Handle nested fields like 'biographical.occupation'
        const [parent, child] = field.split('.');
        if (parent && child && person[parent as keyof IPersonProfile] && typeof person[parent as keyof IPersonProfile] === 'object') {
          if (!partial[parent]) partial[parent] = {};
          partial[parent][child] = (person[parent as keyof IPersonProfile] as any)[child];
        }
      } else {
        // Handle top-level fields
        if (person[field as keyof IPersonProfile]) {
          partial[field] = person[field as keyof IPersonProfile];
        }
      }
    });

    return partial as IPersonProfile;
  }

  /**
   * Check data freshness based on multiple criteria
   */
  private async checkDataFreshness(person: IPersonProfile): Promise<{
    isFresh: boolean;
    age: number;
    staleness: 'fresh' | 'moderate' | 'stale' | 'very_stale';
    reasons: string[];
    recommendedAction: 'none' | 'background_refresh' | 'immediate_refresh';
  }> {
    const now = Date.now();
    const lastUpdated = person.updatedAt.getTime();
    const ageInHours = (now - lastUpdated) / (1000 * 60 * 60);
    const ageInDays = ageInHours / 24;

    const reasons: string[] = [];
    let staleness: 'fresh' | 'moderate' | 'stale' | 'very_stale' = 'fresh';
    let recommendedAction: 'none' | 'background_refresh' | 'immediate_refresh' = 'none';

    // Age-based freshness check
    if (ageInHours < 6) {
      staleness = 'fresh';
    } else if (ageInHours < 24) {
      staleness = 'moderate';
      reasons.push(`Data is ${Math.round(ageInHours)} hours old`);
      recommendedAction = 'background_refresh';
    } else if (ageInDays < 7) {
      staleness = 'stale';
      reasons.push(`Data is ${Math.round(ageInDays)} days old`);
      recommendedAction = 'background_refresh';
    } else {
      staleness = 'very_stale';
      reasons.push(`Data is ${Math.round(ageInDays)} days old`);
      recommendedAction = 'immediate_refresh';
    }

    // Popularity-based freshness (popular profiles need more frequent updates)
    if (person.popularityScore > 800 && ageInHours > 12) {
      reasons.push('High popularity profile needs frequent updates');
      if (recommendedAction === 'none') recommendedAction = 'background_refresh';
    }

    // Check for incomplete data that might need refresh
    const completenessScore = this.calculateDataCompleteness(person);
    if (completenessScore < 0.7 && ageInDays > 1) {
      reasons.push(`Low data completeness (${Math.round(completenessScore * 100)}%)`);
      if (recommendedAction === 'none') recommendedAction = 'background_refresh';
    }

    const isFresh = staleness === 'fresh' && reasons.length === 0;

    return {
      isFresh,
      age: ageInHours,
      staleness,
      reasons,
      recommendedAction
    };
  }

  /**
   * Calculate data completeness score (0-1)
   */
  private calculateDataCompleteness(person: IPersonProfile): number {
    let score = 0;
    let maxScore = 0;

    // Biographical data (weight: 0.3)
    maxScore += 0.3;
    if (person.biographical.fullName) score += 0.1;
    if (person.biographical.occupation) score += 0.1;
    if (person.biographical.nationality) score += 0.05;
    if (person.biographical.birthDate) score += 0.05;

    // Education data (weight: 0.25)
    maxScore += 0.25;
    if (person.education && person.education.length > 0) {
      score += Math.min(person.education.length * 0.05, 0.25);
    }

    // Career data (weight: 0.25)
    maxScore += 0.25;
    if (person.career && person.career.length > 0) {
      score += Math.min(person.career.length * 0.05, 0.25);
    }

    // Achievements data (weight: 0.2)
    maxScore += 0.2;
    if (person.achievements && person.achievements.length > 0) {
      score += Math.min(person.achievements.length * 0.04, 0.2);
    }

    return maxScore > 0 ? score / maxScore : 0;
  }

  /**
   * Trigger background refresh for stale data
   */
  private async triggerBackgroundRefresh(
    personId: string, 
    personName: string, 
    freshnessResult: any
  ): Promise<void> {
    try {
      // Import background services dynamically to avoid circular dependencies
      const { backgroundJobQueue } = await import('./BackgroundJobQueue');
      const { JobPriority } = await import('../models/BackgroundJob');

      // Determine priority based on staleness and reasons
      let priority = JobPriority.MEDIUM;
      
      if (freshnessResult.recommendedAction === 'immediate_refresh') {
        priority = JobPriority.HIGH;
      } else if (freshnessResult.staleness === 'very_stale') {
        priority = JobPriority.HIGH;
      } else if (freshnessResult.reasons.some((r: string) => r.includes('popularity'))) {
        priority = JobPriority.HIGH;
      }

      // Schedule background refresh
      const jobId = await backgroundJobQueue.scheduleDataRefresh(
        personId,
        personName,
        priority
      );

      logger.info(`Scheduled background refresh for ${personId} with priority ${priority}, jobId: ${jobId}`);
      
    } catch (error) {
      logger.error(`Failed to trigger background refresh for ${personId}:`, error as string);
      // Don't throw - this is non-critical for the main request
    }
  }

  /**
   * Update view count asynchronously (non-blocking)
   */
  private updateViewCountAsync(person: IPersonProfile): void {
    // Use setImmediate to ensure this runs after the current event loop
    setImmediate(async () => {
      try {
        await (person as any).updateViewCount();
      } catch (error) {
        logger.error(`Failed to update view count for ${person.personId}:`, error as string);
        // Don't throw - this is non-critical
      }
    });
  }

  /**
   * Get search analytics for performance monitoring
   */
  async getSearchAnalytics(timeframe: 'hour' | 'day' | 'week' = 'day'): Promise<{
    totalSearches: number;
    averageResponseTime: number;
    averageResultCount: number;
    topQueries: Array<{ query: string; count: number }>;
    performanceMetrics: {
      fastSearches: number; // < 2s
      slowSearches: number; // > 5s
    };
  }> {
    try {
      const timeframeDuration = {
        hour: 60 * 60 * 1000,
        day: 24 * 60 * 60 * 1000,
        week: 7 * 24 * 60 * 60 * 1000
      };

      const startTime = new Date(Date.now() - timeframeDuration[timeframe]);

      const analytics = await SearchHistory.aggregate([
        {
          $match: {
            searchedAt: { $gte: startTime }
          }
        },
        {
          $group: {
            _id: null,
            totalSearches: { $sum: 1 },
            averageResponseTime: { $avg: '$responseTime' },
            averageResultCount: { $avg: '$resultCount' },
            fastSearches: {
              $sum: { $cond: [{ $lt: ['$responseTime', 2000] }, 1, 0] }
            },
            slowSearches: {
              $sum: { $cond: [{ $gt: ['$responseTime', 5000] }, 1, 0] }
            }
          }
        }
      ]);

      const topQueries = await SearchHistory.aggregate([
        {
          $match: {
            searchedAt: { $gte: startTime },
            query: { $exists: true, $nin: [null, ''] }
          }
        },
        {
          $group: {
            _id: '$query',
            count: { $sum: 1 }
          }
        },
        {
          $sort: { count: -1 }
        },
        {
          $limit: 10
        },
        {
          $project: {
            query: '$_id',
            count: 1,
            _id: 0
          }
        }
      ]);

      const result = analytics[0] || {
        totalSearches: 0,
        averageResponseTime: 0,
        averageResultCount: 0,
        fastSearches: 0,
        slowSearches: 0
      };

      return {
        ...result,
        topQueries,
        performanceMetrics: {
          fastSearches: result.fastSearches,
          slowSearches: result.slowSearches
        }
      };
    } catch (error) {
      logger.error('Error getting search analytics:', error as string);
      return {
        totalSearches: 0,
        averageResponseTime: 0,
        averageResultCount: 0,
        topQueries: [],
        performanceMetrics: {
          fastSearches: 0,
          slowSearches: 0
        }
      };
    }
  }
}