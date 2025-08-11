import { Router, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import { SearchHistory } from '../models/SearchHistory';
import { Bookmark } from '../models/Bookmark';
import { authenticate } from '../middleware/auth';
import { asyncHandler } from '../middleware';
import logger from '../utils/logger';
import mongoose from 'mongoose';

const router = Router();

// Rate limiting for user endpoints
const userLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // limit each IP to 100 requests per windowMs
  message: {
    status: 'error',
    message: 'Too many user requests, please try again later.',
  },
  standardHeaders: true,
  legacyHeaders: false,
});

const historyLimiter = rateLimit({
  windowMs: 5 * 60 * 1000, // 5 minutes
  max: 50, // limit each IP to 50 requests per 5 minutes
  message: {
    status: 'error',
    message: 'Too many history requests, please try again later.',
  },
  standardHeaders: true,
  legacyHeaders: false,
});

/**
 * @route   GET /api/user/profile
 * @desc    Get current user profile
 * @access  Private
 * @requirements 5.1, 5.2
 */
router.get('/profile',
  authenticate,
  userLimiter,
  asyncHandler(async (req: Request, res: Response) => {
    try {
      const user = req.user!;

      // Update last activity
      user.lastActivity = new Date();
      await user.save();

      res.json({
        status: 'success',
        message: 'User profile retrieved successfully',
        data: {
          user: {
            id: user._id,
            email: user.email,
            username: user.username,
            profile: {
              firstName: user.profile.firstName,
              lastName: user.profile.lastName,
              displayName: user.profile.displayName,
              avatar: user.profile.avatar,
              bio: user.profile.bio,
              website: user.profile.website,
              location: user.profile.location,
              occupation: user.profile.occupation,
            },
            preferences: user.preferences,
            settings: {
              // Only return safe settings (exclude sensitive ones)
              twoFactorEnabled: user.settings.twoFactorEnabled,
              loginNotifications: user.settings.loginNotifications,
              sessionTimeout: user.settings.sessionTimeout,
              apiAccessEnabled: user.settings.apiAccessEnabled,
              apiRateLimit: user.settings.apiRateLimit,
            },
            isVerified: user.isVerified,
            searchCount: user.searchCount,
            bookmarkCount: user.bookmarkCount,
            lastLogin: user.lastLogin,
            lastActivity: user.lastActivity,
            createdAt: user.createdAt,
          },
        },
      });
    } catch (error) {
      logger.error('Error retrieving user profile:', error);
      
      res.status(500).json({
        status: 'error',
        message: 'An error occurred while retrieving user profile. Please try again.',
        data: null,
      });
    }
  })
);

/**
 * @route   PUT /api/user/profile
 * @desc    Update user profile
 * @access  Private
 * @requirements 5.1, 5.2
 */
router.put('/profile',
  authenticate,
  userLimiter,
  asyncHandler(async (req: Request, res: Response) => {
    const {
      profile,
      preferences,
      settings
    } = req.body;

    try {
      const user = req.user!;

      // Update profile fields if provided
      if (profile) {
        const allowedProfileFields = [
          'firstName', 'lastName', 'displayName', 'avatar', 
          'bio', 'website', 'location', 'occupation'
        ];
        
        for (const field of allowedProfileFields) {
          if (profile[field] !== undefined) {
            user.profile[field] = profile[field];
          }
        }
      }

      // Update preferences if provided
      if (preferences) {
        const allowedPreferenceFields = [
          'theme', 'language', 'timezone', 'emailNotifications',
          'searchHistoryEnabled', 'publicProfile', 'dataRetentionDays'
        ];
        
        for (const field of allowedPreferenceFields) {
          if (preferences[field] !== undefined) {
            user.preferences[field] = preferences[field];
          }
        }

        // Update display settings if provided
        if (preferences.displaySettings) {
          const allowedDisplayFields = [
            'showBiographical', 'showEducation', 'showCareer', 'showAchievements',
            'timelineView', 'resultsPerPage'
          ];
          
          for (const field of allowedDisplayFields) {
            if (preferences.displaySettings[field] !== undefined) {
              user.preferences.displaySettings[field] = preferences.displaySettings[field];
            }
          }
        }
      }

      // Update settings if provided (only safe settings)
      if (settings) {
        const allowedSettingsFields = [
          'loginNotifications', 'sessionTimeout', 'apiAccessEnabled', 'apiRateLimit'
        ];
        
        for (const field of allowedSettingsFields) {
          if (settings[field] !== undefined) {
            user.settings[field] = settings[field];
          }
        }
      }

      // Save updated user
      await user.save();

      res.json({
        status: 'success',
        message: 'User profile updated successfully',
        data: {
          user: {
            id: user._id,
            email: user.email,
            username: user.username,
            profile: user.profile,
            preferences: user.preferences,
            settings: {
              twoFactorEnabled: user.settings.twoFactorEnabled,
              loginNotifications: user.settings.loginNotifications,
              sessionTimeout: user.settings.sessionTimeout,
              apiAccessEnabled: user.settings.apiAccessEnabled,
              apiRateLimit: user.settings.apiRateLimit,
            },
            updatedAt: user.updatedAt,
          },
        },
      });
    } catch (error) {
      logger.error('Error updating user profile:', error);
      
      res.status(500).json({
        status: 'error',
        message: 'An error occurred while updating user profile. Please try again.',
        data: null,
      });
    }
  })
);

/**
 * @route   GET /api/user/history
 * @desc    Get user search history
 * @access  Private
 * @requirements 5.3, 9.1, 9.2
 */
router.get('/history',
  authenticate,
  historyLimiter,
  asyncHandler(async (req: Request, res: Response) => {
    try {
      const user = req.user!;
      const { 
        limit = 50, 
        skip = 0, 
        query,
        searchType,
        startDate,
        endDate
      } = req.query;

      // Check if user has search history enabled
      if (!user.preferences.searchHistoryEnabled) {
        return res.json({
          status: 'success',
          message: 'Search history is disabled for this user',
          data: {
            history: [],
            total: 0,
            hasMore: false,
          },
        });
      }

      // Build query filter
      const filter: any = { 
        userId: user._id, 
        isDeleted: false 
      };

      // Add search query filter if provided
      if (query && typeof query === 'string') {
        filter.normalizedQuery = { $regex: query.toLowerCase(), $options: 'i' };
      }

      // Add search type filter if provided
      if (searchType && typeof searchType === 'string') {
        filter.searchType = searchType;
      }

      // Add date range filter if provided
      if (startDate || endDate) {
        filter.searchedAt = {};
        if (startDate) {
          filter.searchedAt.$gte = new Date(startDate as string);
        }
        if (endDate) {
          filter.searchedAt.$lte = new Date(endDate as string);
        }
      }

      // Get search history with pagination
      const history = await SearchHistory.find(filter)
        .sort({ searchedAt: -1 })
        .limit(parseInt(limit as string))
        .skip(parseInt(skip as string))
        .lean();

      // Get total count for pagination
      const total = await SearchHistory.countDocuments(filter);

      res.json({
        status: 'success',
        message: 'Search history retrieved successfully',
        data: {
          history: history.map(item => ({
            id: item._id,
            query: item.query,
            searchType: item.searchType,
            resultCount: item.resultCount,
            clickedResults: item.clickedResults,
            searchDuration: item.searchDuration,
            dataSource: item.dataSource,
            cacheHitRate: item.cacheHitRate,
            searchedAt: item.searchedAt,
            results: item.results.slice(0, 5), // Only return first 5 results for overview
          })),
          pagination: {
            total,
            limit: parseInt(limit as string),
            skip: parseInt(skip as string),
            hasMore: total > parseInt(skip as string) + parseInt(limit as string),
          },
        },
      });
    } catch (error) {
      logger.error('Error retrieving search history:', error);
      
      res.status(500).json({
        status: 'error',
        message: 'An error occurred while retrieving search history. Please try again.',
        data: null,
      });
    }
  })
);

/**
 * @route   DELETE /api/user/history/:id
 * @desc    Delete specific search history entry
 * @access  Private
 * @requirements 5.3, 9.4
 */
router.delete('/history/:id',
  authenticate,
  historyLimiter,
  asyncHandler(async (req: Request, res: Response) => {
    try {
      const user = req.user!;
      const { id } = req.params;

      // Validate ObjectId
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({
          status: 'fail',
          message: 'Invalid search history ID',
        });
      }

      // Find and soft delete the search history entry
      const historyEntry = await SearchHistory.findOne({
        _id: id,
        userId: user._id,
        isDeleted: false,
      });

      if (!historyEntry) {
        return res.status(404).json({
          status: 'fail',
          message: 'Search history entry not found',
        });
      }

      // Soft delete the entry
      await historyEntry.softDelete();

      res.json({
        status: 'success',
        message: 'Search history entry deleted successfully',
        data: {
          deletedId: id,
        },
      });
    } catch (error) {
      logger.error('Error deleting search history entry:', error);
      
      res.status(500).json({
        status: 'error',
        message: 'An error occurred while deleting search history entry. Please try again.',
        data: null,
      });
    }
  })
);

/**
 * @route   DELETE /api/user/history
 * @desc    Clear all search history for user
 * @access  Private
 * @requirements 5.3, 9.4
 */
router.delete('/history',
  authenticate,
  historyLimiter,
  asyncHandler(async (req: Request, res: Response) => {
    try {
      const user = req.user!;

      // Soft delete all search history entries for the user
      const result = await SearchHistory.updateMany(
        { userId: user._id, isDeleted: false },
        { $set: { isDeleted: true } }
      );

      res.json({
        status: 'success',
        message: 'All search history cleared successfully',
        data: {
          deletedCount: result.modifiedCount,
        },
      });
    } catch (error) {
      logger.error('Error clearing search history:', error);
      
      res.status(500).json({
        status: 'error',
        message: 'An error occurred while clearing search history. Please try again.',
        data: null,
      });
    }
  })
);

/**
 * @route   GET /api/user/bookmarks
 * @desc    Get user bookmarks
 * @access  Private
 * @requirements 5.4
 */
router.get('/bookmarks',
  authenticate,
  userLimiter,
  asyncHandler(async (req: Request, res: Response) => {
    try {
      const user = req.user!;
      const { 
        limit = 50, 
        skip = 0, 
        category,
        tags,
        isFavorite,
        sortBy = 'createdAt',
        sortOrder = 'desc'
      } = req.query;

      // Build query options
      const options: any = {
        limit: parseInt(limit as string),
        skip: parseInt(skip as string),
      };

      if (category && typeof category === 'string') {
        options.category = category;
      }

      if (tags && typeof tags === 'string') {
        options.tags = tags.split(',').map(tag => tag.trim());
      }

      if (isFavorite !== undefined) {
        options.isFavorite = isFavorite === 'true';
      }

      // Get bookmarks
      const bookmarks = await Bookmark.findByUser(user._id, options);

      // Apply sorting
      const sortDirection = sortOrder === 'desc' ? -1 : 1;
      const sortOptions: any = {};
      
      if (sortBy === 'name') {
        sortOptions.personName = sortDirection;
      } else if (sortBy === 'accessed') {
        sortOptions.lastAccessed = sortDirection;
      } else {
        sortOptions.createdAt = sortDirection;
      }

      const sortedBookmarks = await Bookmark.find(bookmarks.getQuery())
        .sort(sortOptions)
        .limit(options.limit)
        .skip(options.skip)
        .lean();

      // Get total count for pagination
      const total = await Bookmark.countDocuments({
        userId: user._id,
        isDeleted: false,
        ...(options.category && { 'category.name': options.category }),
        ...(options.tags && { tags: { $in: options.tags } }),
        ...(options.isFavorite !== undefined && { isFavorite: options.isFavorite }),
      });

      // Get user's categories and tags for filtering
      const [categories, userTags] = await Promise.all([
        Bookmark.getUserCategories(user._id),
        Bookmark.getUserTags(user._id),
      ]);

      res.json({
        status: 'success',
        message: 'Bookmarks retrieved successfully',
        data: {
          bookmarks: sortedBookmarks.map(bookmark => ({
            id: bookmark._id,
            personId: bookmark.personId,
            personName: bookmark.personName,
            personSlug: bookmark.personSlug,
            title: bookmark.title,
            category: bookmark.category,
            tags: bookmark.tags,
            isFavorite: bookmark.isFavorite,
            accessCount: bookmark.accessCount,
            lastAccessed: bookmark.lastAccessed,
            bookmarkedFrom: bookmark.bookmarkedFrom,
            createdAt: bookmark.createdAt,
            updatedAt: bookmark.updatedAt,
            notes: bookmark.notes,
          })),
          pagination: {
            total,
            limit: parseInt(limit as string),
            skip: parseInt(skip as string),
            hasMore: total > parseInt(skip as string) + parseInt(limit as string),
          },
          filters: {
            categories: categories.map(cat => ({
              name: cat._id,
              count: cat.count,
              color: cat.color,
            })),
            tags: userTags.map(tag => ({
              name: tag._id,
              count: tag.count,
            })),
          },
        },
      });
    } catch (error) {
      logger.error('Error retrieving bookmarks:', error);
      
      res.status(500).json({
        status: 'error',
        message: 'An error occurred while retrieving bookmarks. Please try again.',
        data: null,
      });
    }
  })
);

/**
 * @route   POST /api/user/bookmarks
 * @desc    Create new bookmark
 * @access  Private
 * @requirements 5.4
 */
router.post('/bookmarks',
  authenticate,
  userLimiter,
  asyncHandler(async (req: Request, res: Response) => {
    try {
      const user = req.user!;
      const {
        personId,
        personName,
        personSlug,
        title,
        category,
        tags = [],
        notes,
        bookmarkedFrom = 'profile',
        sourceSearchQuery,
        sourceUrl,
        isPrivate = true,
        isFavorite = false,
      } = req.body;

      // Validate required fields
      if (!personId || !personName || !personSlug) {
        return res.status(400).json({
          status: 'fail',
          message: 'personId, personName, and personSlug are required',
        });
      }

      // Check if bookmark already exists
      const existingBookmark = await Bookmark.findOne({
        userId: user._id,
        personId,
        isDeleted: false,
      });

      if (existingBookmark) {
        return res.status(409).json({
          status: 'fail',
          message: 'Person is already bookmarked',
          data: {
            existingBookmark: {
              id: existingBookmark._id,
              createdAt: existingBookmark.createdAt,
            },
          },
        });
      }

      // Create new bookmark
      const bookmark = new Bookmark({
        userId: user._id,
        personId,
        personName,
        personSlug,
        title: title || personName,
        category: category || { name: 'General' },
        tags: Array.isArray(tags) ? tags : [],
        bookmarkedFrom,
        sourceSearchQuery,
        sourceUrl,
        isPrivate,
        isFavorite,
      });

      // Add initial note if provided
      if (notes && typeof notes === 'string') {
        bookmark.notes.push({
          content: notes,
          createdAt: new Date(),
          updatedAt: new Date(),
        });
      }

      await bookmark.save();

      // Update user bookmark count
      user.bookmarkCount += 1;
      await user.save();

      res.status(201).json({
        status: 'success',
        message: 'Bookmark created successfully',
        data: {
          bookmark: {
            id: bookmark._id,
            personId: bookmark.personId,
            personName: bookmark.personName,
            personSlug: bookmark.personSlug,
            title: bookmark.title,
            category: bookmark.category,
            tags: bookmark.tags,
            isFavorite: bookmark.isFavorite,
            isPrivate: bookmark.isPrivate,
            bookmarkedFrom: bookmark.bookmarkedFrom,
            createdAt: bookmark.createdAt,
            notes: bookmark.notes,
          },
        },
      });
    } catch (error) {
      logger.error('Error creating bookmark:', error);
      
      res.status(500).json({
        status: 'error',
        message: 'An error occurred while creating bookmark. Please try again.',
        data: null,
      });
    }
  })
);

/**
 * @route   PUT /api/user/bookmarks/:id
 * @desc    Update bookmark
 * @access  Private
 * @requirements 5.4
 */
router.put('/bookmarks/:id',
  authenticate,
  userLimiter,
  asyncHandler(async (req: Request, res: Response) => {
    try {
      const user = req.user!;
      const { id } = req.params;
      const {
        title,
        category,
        tags,
        isPrivate,
        isFavorite,
        reminderDate,
      } = req.body;

      // Validate ObjectId
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({
          status: 'fail',
          message: 'Invalid bookmark ID',
        });
      }

      // Find bookmark
      const bookmark = await Bookmark.findOne({
        _id: id,
        userId: user._id,
        isDeleted: false,
      });

      if (!bookmark) {
        return res.status(404).json({
          status: 'fail',
          message: 'Bookmark not found',
        });
      }

      // Update fields if provided
      if (title !== undefined) bookmark.title = title;
      if (category !== undefined) bookmark.category = category;
      if (tags !== undefined) bookmark.tags = Array.isArray(tags) ? tags : [];
      if (isPrivate !== undefined) bookmark.isPrivate = isPrivate;
      if (isFavorite !== undefined) bookmark.isFavorite = isFavorite;
      if (reminderDate !== undefined) {
        bookmark.reminderDate = reminderDate ? new Date(reminderDate) : undefined;
        bookmark.reminderSent = false;
      }

      await bookmark.save();

      res.json({
        status: 'success',
        message: 'Bookmark updated successfully',
        data: {
          bookmark: {
            id: bookmark._id,
            title: bookmark.title,
            category: bookmark.category,
            tags: bookmark.tags,
            isPrivate: bookmark.isPrivate,
            isFavorite: bookmark.isFavorite,
            reminderDate: bookmark.reminderDate,
            updatedAt: bookmark.updatedAt,
          },
        },
      });
    } catch (error) {
      logger.error('Error updating bookmark:', error);
      
      res.status(500).json({
        status: 'error',
        message: 'An error occurred while updating bookmark. Please try again.',
        data: null,
      });
    }
  })
);

/**
 * @route   DELETE /api/user/bookmarks/:id
 * @desc    Delete bookmark
 * @access  Private
 * @requirements 5.4
 */
router.delete('/bookmarks/:id',
  authenticate,
  userLimiter,
  asyncHandler(async (req: Request, res: Response) => {
    try {
      const user = req.user!;
      const { id } = req.params;

      // Validate ObjectId
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({
          status: 'fail',
          message: 'Invalid bookmark ID',
        });
      }

      // Find and soft delete bookmark
      const bookmark = await Bookmark.findOne({
        _id: id,
        userId: user._id,
        isDeleted: false,
      });

      if (!bookmark) {
        return res.status(404).json({
          status: 'fail',
          message: 'Bookmark not found',
        });
      }

      await bookmark.softDelete();

      // Update user bookmark count
      user.bookmarkCount = Math.max(0, user.bookmarkCount - 1);
      await user.save();

      res.json({
        status: 'success',
        message: 'Bookmark deleted successfully',
        data: {
          deletedId: id,
        },
      });
    } catch (error) {
      logger.error('Error deleting bookmark:', error);
      
      res.status(500).json({
        status: 'error',
        message: 'An error occurred while deleting bookmark. Please try again.',
        data: null,
      });
    }
  })
);

export default router;