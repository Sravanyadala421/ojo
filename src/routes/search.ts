import { Router, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import { SearchService } from '../services/SearchService';
import { authenticate } from '../middleware/auth';
import { asyncHandler } from '../middleware';
import logger from '../utils/logger';

const router = Router();

// Rate limiting for search endpoints
const searchLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // limit each IP to 100 requests per windowMs
  message: {
    status: 'error',
    message: 'Too many search requests, please try again later.',
  },
  standardHeaders: true,
  legacyHeaders: false,
});

const suggestionsLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 60, // limit each IP to 60 requests per minute for suggestions
  message: {
    status: 'error',
    message: 'Too many suggestion requests, please try again later.',
  },
  standardHeaders: true,
  legacyHeaders: false,
});

/**
 * @route   GET /api/search
 * @desc    Search for persons by name with query parameters
 * @access  Public
 * @requirements 1.1, 1.2, 1.4
 */
router.get('/',
  searchLimiter,
  asyncHandler(async (req: Request, res: Response) => {
    const { 
      q: query,
      limit = '10',
      offset = '0',
      sortBy = 'relevance',
      includeInactive = 'false',
      minRelevanceScore = '0.1'
    } = req.query;

    // Validate required query parameter
    if (!query || typeof query !== 'string') {
      return res.status(400).json({
        status: 'fail',
        message: 'Query parameter "q" is required and must be a string',
        data: null,
      });
    }

    // Validate query length
    if (query.trim().length < 2) {
      return res.status(400).json({
        status: 'fail',
        message: 'Query must be at least 2 characters long',
        data: null,
      });
    }

    // Validate and parse numeric parameters
    const parsedLimit = parseInt(limit as string, 10);
    const parsedOffset = parseInt(offset as string, 10);
    const parsedMinScore = parseFloat(minRelevanceScore as string);

    if (isNaN(parsedLimit) || parsedLimit < 1 || parsedLimit > 50) {
      return res.status(400).json({
        status: 'fail',
        message: 'Limit must be a number between 1 and 50',
        data: null,
      });
    }

    if (isNaN(parsedOffset) || parsedOffset < 0) {
      return res.status(400).json({
        status: 'fail',
        message: 'Offset must be a non-negative number',
        data: null,
      });
    }

    if (isNaN(parsedMinScore) || parsedMinScore < 0 || parsedMinScore > 1) {
      return res.status(400).json({
        status: 'fail',
        message: 'minRelevanceScore must be a number between 0 and 1',
        data: null,
      });
    }

    // Validate sortBy parameter
    const validSortOptions = ['relevance', 'popularity', 'recent'];
    if (!validSortOptions.includes(sortBy as string)) {
      return res.status(400).json({
        status: 'fail',
        message: `sortBy must be one of: ${validSortOptions.join(', ')}`,
        data: null,
      });
    }

    try {
      const searchService = new SearchService();
      const userId = req.userId; // Optional, from auth middleware if present
      
      // Build search options
      const searchOptions = {
        limit: parsedLimit,
        offset: parsedOffset,
        sortBy: sortBy as 'relevance' | 'popularity' | 'recent',
        includeInactive: includeInactive === 'true',
        minRelevanceScore: parsedMinScore,
      };

      // Build context for analytics
      const context = {
        sessionId: req.sessionID,
        userAgent: req.get('User-Agent'),
        ipAddress: req.ip,
        referrer: req.get('Referer'),
      };

      const startTime = Date.now();
      const { results, searchId } = await searchService.searchPerson(
        query.trim(),
        userId,
        searchOptions,
        context
      );
      const responseTime = Date.now() - startTime;

      logger.info(`Search completed: "${query}" - ${results.length} results in ${responseTime}ms`);

      res.json({
        status: 'success',
        message: `Found ${results.length} results for "${query}"`,
        data: {
          query: query.trim(),
          results,
          pagination: {
            limit: parsedLimit,
            offset: parsedOffset,
            total: results.length,
            hasMore: results.length === parsedLimit, // Simple check
          },
          searchId,
          responseTime,
        },
      });
    } catch (error) {
      logger.error('Search error:', error);
      
      res.status(500).json({
        status: 'error',
        message: 'An error occurred while searching. Please try again.',
        data: null,
      });
    }
  })
);

/**
 * @route   GET /api/search/person/:id
 * @desc    Get detailed person information by ID
 * @access  Public
 * @requirements 1.2, 1.3, 6.1, 6.2
 */
router.get('/person/:id',
  searchLimiter,
  asyncHandler(async (req: Request, res: Response) => {
    const { id: personId } = req.params;
    const { 
      fields,
      checkFreshness = 'true',
      triggerRefreshIfStale = 'true'
    } = req.query;

    // Validate personId
    if (!personId || typeof personId !== 'string') {
      return res.status(400).json({
        status: 'fail',
        message: 'Person ID is required',
        data: null,
      });
    }

    // Validate and parse fields parameter
    let parsedFields: string[] | undefined;
    if (fields && typeof fields === 'string') {
      parsedFields = fields.split(',').map(field => field.trim()).filter(Boolean);
      
      // Validate field names (basic validation)
      const validFields = [
        'biographical', 'education', 'career', 'achievements', 
        'timeline', 'sources', 'popularityScore', 'lastUpdated'
      ];
      const invalidFields = parsedFields.filter(field => !validFields.includes(field));
      
      if (invalidFields.length > 0) {
        return res.status(400).json({
          status: 'fail',
          message: `Invalid fields: ${invalidFields.join(', ')}. Valid fields: ${validFields.join(', ')}`,
          data: null,
        });
      }
    }

    try {
      const searchService = new SearchService();
      
      const options = {
        fields: parsedFields,
        checkFreshness: checkFreshness === 'true',
        triggerRefreshIfStale: triggerRefreshIfStale === 'true',
      };

      const startTime = Date.now();
      const person = await searchService.getPersonDetails(personId, options);
      const responseTime = Date.now() - startTime;

      if (!person) {
        return res.status(404).json({
          status: 'fail',
          message: 'Person not found',
          data: null,
        });
      }

      logger.info(`Person details retrieved: ${personId} in ${responseTime}ms`);

      res.json({
        status: 'success',
        message: 'Person details retrieved successfully',
        data: {
          person,
          responseTime,
          cached: responseTime < 100, // Simple heuristic for cache hit
        },
      });
    } catch (error) {
      logger.error(`Error retrieving person details for ${personId}:`, error);
      
      res.status(500).json({
        status: 'error',
        message: 'An error occurred while retrieving person details. Please try again.',
        data: null,
      });
    }
  })
);

/**
 * @route   GET /api/search/suggestions
 * @desc    Get search auto-complete suggestions
 * @access  Public
 * @requirements 1.4
 */
router.get('/suggestions',
  suggestionsLimiter,
  asyncHandler(async (req: Request, res: Response) => {
    const { q: query, limit = '10' } = req.query;

    // Validate required query parameter
    if (!query || typeof query !== 'string') {
      return res.status(400).json({
        status: 'fail',
        message: 'Query parameter "q" is required and must be a string',
        data: null,
      });
    }

    // Validate query length
    if (query.trim().length < 2) {
      return res.json({
        status: 'success',
        message: 'Query too short for suggestions',
        data: {
          query: query.trim(),
          suggestions: [],
        },
      });
    }

    // Validate and parse limit parameter
    const parsedLimit = parseInt(limit as string, 10);
    if (isNaN(parsedLimit) || parsedLimit < 1 || parsedLimit > 20) {
      return res.status(400).json({
        status: 'fail',
        message: 'Limit must be a number between 1 and 20',
        data: null,
      });
    }

    try {
      const searchService = new SearchService();
      
      const startTime = Date.now();
      const suggestions = await searchService.getSuggestions(query.trim(), parsedLimit);
      const responseTime = Date.now() - startTime;

      logger.info(`Suggestions retrieved: "${query}" - ${suggestions.length} suggestions in ${responseTime}ms`);

      res.json({
        status: 'success',
        message: `Found ${suggestions.length} suggestions for "${query}"`,
        data: {
          query: query.trim(),
          suggestions,
          responseTime,
        },
      });
    } catch (error) {
      logger.error('Suggestions error:', error);
      
      res.status(500).json({
        status: 'error',
        message: 'An error occurred while retrieving suggestions. Please try again.',
        data: null,
      });
    }
  })
);

/**
 * @route   GET /api/search/trending
 * @desc    Get trending searches
 * @access  Public
 * @requirements 9.3
 */
router.get('/trending',
  searchLimiter,
  asyncHandler(async (req: Request, res: Response) => {
    const { 
      period = 'daily',
      limit = '10'
    } = req.query;

    // Validate period parameter
    const validPeriods = ['hourly', 'daily', 'weekly'];
    if (!validPeriods.includes(period as string)) {
      return res.status(400).json({
        status: 'fail',
        message: `Period must be one of: ${validPeriods.join(', ')}`,
        data: null,
      });
    }

    // Validate and parse limit parameter
    const parsedLimit = parseInt(limit as string, 10);
    if (isNaN(parsedLimit) || parsedLimit < 1 || parsedLimit > 50) {
      return res.status(400).json({
        status: 'fail',
        message: 'Limit must be a number between 1 and 50',
        data: null,
      });
    }

    try {
      const searchService = new SearchService();
      
      const startTime = Date.now();
      const trending = await searchService.getTrendingSearches(
        period as 'hourly' | 'daily' | 'weekly',
        parsedLimit
      );
      const responseTime = Date.now() - startTime;

      logger.info(`Trending searches retrieved: ${period} - ${trending.length} results in ${responseTime}ms`);

      res.json({
        status: 'success',
        message: `Retrieved ${trending.length} trending searches for ${period} period`,
        data: {
          period,
          trending,
          responseTime,
        },
      });
    } catch (error) {
      logger.error('Trending searches error:', error);
      
      res.status(500).json({
        status: 'error',
        message: 'An error occurred while retrieving trending searches. Please try again.',
        data: null,
      });
    }
  })
);

/**
 * @route   POST /api/search/track-click
 * @desc    Track click-through on search result
 * @access  Public
 * @requirements 9.4
 */
router.post('/track-click',
  searchLimiter,
  asyncHandler(async (req: Request, res: Response) => {
    const { 
      searchId,
      personId,
      personName,
      rank,
      searchStartTime
    } = req.body;

    // Validate required fields
    if (!searchId || !personId || !personName || rank === undefined || !searchStartTime) {
      return res.status(400).json({
        status: 'fail',
        message: 'searchId, personId, personName, rank, and searchStartTime are required',
        data: null,
      });
    }

    // Validate types
    if (typeof searchId !== 'string' || typeof personId !== 'string' || 
        typeof personName !== 'string' || typeof rank !== 'number' || 
        typeof searchStartTime !== 'number') {
      return res.status(400).json({
        status: 'fail',
        message: 'Invalid parameter types',
        data: null,
      });
    }

    try {
      const searchService = new SearchService();
      
      await searchService.trackClick(
        searchId,
        personId,
        personName,
        rank,
        searchStartTime
      );

      res.json({
        status: 'success',
        message: 'Click tracked successfully',
        data: null,
      });
    } catch (error) {
      logger.error('Click tracking error:', error);
      
      // Don't fail the request for tracking errors
      res.json({
        status: 'success',
        message: 'Click tracking failed but request processed',
        data: null,
      });
    }
  })
);

export default router;