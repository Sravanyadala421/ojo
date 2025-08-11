import mongoose, { Schema, Document } from 'mongoose';

// Search performance metrics interface
interface ISearchPerformance {
  responseTime: number;
  cacheHitRate: number;
  apiCallsUsed: number;
  resultsReturned: number;
  errorOccurred: boolean;
  errorType?: string;
}

// Click-through tracking interface
interface IClickThroughData {
  personId: string;
  personName: string;
  rank: number;
  clickedAt: Date;
  timeToClick: number; // milliseconds from search to click
}

// Search analytics main interface
export interface ISearchAnalytics extends Document {
  // Search identification
  searchId: string;
  sessionId?: string;
  userId?: mongoose.Types.ObjectId;
  
  // Search details
  query: string;
  normalizedQuery: string;
  searchType: 'name' | 'occupation' | 'keyword' | 'advanced';
  
  // Performance metrics
  performance: ISearchPerformance;
  
  // User interaction tracking
  clickThroughData: IClickThroughData[];
  totalClicks: number;
  clickThroughRate: number;
  timeSpentOnResults: number; // seconds
  
  // Search context
  userAgent?: string;
  ipAddress?: string;
  referrer?: string;
  deviceType: 'desktop' | 'mobile' | 'tablet' | 'unknown';
  
  // Geographic data (optional)
  country?: string;
  region?: string;
  city?: string;
  
  // Timestamps
  searchedAt: Date;
  lastInteractionAt?: Date;
  
  // Metadata
  isBot: boolean;
  isValid: boolean; // false for spam/invalid searches
}

// Search performance sub-schema
const SearchPerformanceSchema = new Schema<ISearchPerformance>({
  responseTime: { type: Number, required: true, min: 0 },
  cacheHitRate: { type: Number, required: true, min: 0, max: 100 },
  apiCallsUsed: { type: Number, required: true, min: 0 },
  resultsReturned: { type: Number, required: true, min: 0 },
  errorOccurred: { type: Boolean, default: false },
  errorType: { type: String, trim: true }
}, { _id: false });

// Click-through data sub-schema
const ClickThroughDataSchema = new Schema<IClickThroughData>({
  personId: { type: String, required: true, trim: true },
  personName: { type: String, required: true, trim: true },
  rank: { type: Number, required: true, min: 1 },
  clickedAt: { type: Date, required: true },
  timeToClick: { type: Number, required: true, min: 0 }
}, { _id: false });

// Main SearchAnalytics schema
const SearchAnalyticsSchema = new Schema<ISearchAnalytics>({
  // Search identification
  searchId: { 
    type: String, 
    required: true, 
    unique: true,
    index: true
  },
  sessionId: { type: String, trim: true, index: true },
  userId: { 
    type: Schema.Types.ObjectId, 
    ref: 'User',
    index: true
  },
  
  // Search details
  query: { 
    type: String, 
    required: true, 
    trim: true,
    maxlength: 200
  },
  normalizedQuery: { 
    type: String, 
    required: true, 
    trim: true, 
    lowercase: true,
    index: true
  },
  searchType: { 
    type: String, 
    required: true,
    enum: ['name', 'occupation', 'keyword', 'advanced'],
    default: 'name',
    index: true
  },
  
  // Performance metrics
  performance: { type: SearchPerformanceSchema, required: true },
  
  // User interaction tracking
  clickThroughData: [ClickThroughDataSchema],
  totalClicks: { type: Number, default: 0, min: 0 },
  clickThroughRate: { type: Number, default: 0, min: 0, max: 100 },
  timeSpentOnResults: { type: Number, default: 0, min: 0 },
  
  // Search context
  userAgent: { type: String, trim: true },
  ipAddress: { type: String, trim: true },
  referrer: { type: String, trim: true },
  deviceType: { 
    type: String, 
    enum: ['desktop', 'mobile', 'tablet', 'unknown'],
    default: 'unknown',
    index: true
  },
  
  // Geographic data
  country: { type: String, trim: true, index: true },
  region: { type: String, trim: true },
  city: { type: String, trim: true },
  
  // Timestamps
  searchedAt: { type: Date, required: true, default: Date.now, index: true },
  lastInteractionAt: { type: Date },
  
  // Metadata
  isBot: { type: Boolean, default: false, index: true },
  isValid: { type: Boolean, default: true, index: true }
}, {
  timestamps: false, // Using custom searchedAt field
  collection: 'search_analytics'
});

// Compound indexes for common queries
SearchAnalyticsSchema.index({ searchedAt: -1, isValid: 1 });
SearchAnalyticsSchema.index({ normalizedQuery: 1, searchedAt: -1 });
SearchAnalyticsSchema.index({ userId: 1, searchedAt: -1 });
SearchAnalyticsSchema.index({ searchType: 1, searchedAt: -1 });
SearchAnalyticsSchema.index({ deviceType: 1, searchedAt: -1 });
SearchAnalyticsSchema.index({ country: 1, searchedAt: -1 });
SearchAnalyticsSchema.index({ 'performance.responseTime': 1, searchedAt: -1 });

// TTL index to automatically delete old analytics data (90 days)
SearchAnalyticsSchema.index({ searchedAt: 1 }, { expireAfterSeconds: 90 * 24 * 60 * 60 });

// Pre-save middleware
SearchAnalyticsSchema.pre('save', function(next) {
  // Normalize query for better analytics
  if (this.isModified('query')) {
    this.normalizedQuery = this.query
      .toLowerCase()
      .trim()
      .replace(/[^\w\s]/g, '')
      .replace(/\s+/g, ' ');
  }
  
  // Calculate click-through rate
  if (this.performance.resultsReturned > 0) {
    this.clickThroughRate = (this.totalClicks / this.performance.resultsReturned) * 100;
  }
  
  // Update last interaction time if there are clicks
  if (this.clickThroughData.length > 0) {
    const lastClick = this.clickThroughData.reduce((latest, click) => 
      click.clickedAt > latest ? click.clickedAt : latest, 
      this.clickThroughData[0]!.clickedAt
    );
    this.lastInteractionAt = lastClick;
  }
  
  next();
});

// Instance methods
SearchAnalyticsSchema.methods.addClick = function(
  personId: string, 
  personName: string, 
  rank: number, 
  timeToClick: number
): Promise<ISearchAnalytics> {
  this.clickThroughData.push({
    personId,
    personName,
    rank,
    clickedAt: new Date(),
    timeToClick
  });
  
  this.totalClicks = this.clickThroughData.length;
  this.lastInteractionAt = new Date();
  
  return this.save();
};

SearchAnalyticsSchema.methods.updateTimeSpent = function(additionalSeconds: number): Promise<ISearchAnalytics> {
  this.timeSpentOnResults += additionalSeconds;
  this.lastInteractionAt = new Date();
  return this.save();
};

SearchAnalyticsSchema.methods.markAsInvalid = function(reason?: string): Promise<ISearchAnalytics> {
  this.isValid = false;
  if (reason && this.performance) {
    this.performance.errorOccurred = true;
    this.performance.errorType = reason;
  }
  return this.save();
};

// Static methods for analytics queries
SearchAnalyticsSchema.statics.getTrendingSearches = function(
  days: number = 7, 
  limit: number = 10,
  excludeBots: boolean = true
) {
  const startDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const matchCriteria: any = {
    searchedAt: { $gte: startDate },
    isValid: true
  };
  
  if (excludeBots) {
    matchCriteria.isBot = false;
  }
  
  return this.aggregate([
    { $match: matchCriteria },
    {
      $group: {
        _id: '$normalizedQuery',
        searchCount: { $sum: 1 },
        uniqueUsers: { $addToSet: '$userId' },
        avgResponseTime: { $avg: '$performance.responseTime' },
        avgClickThroughRate: { $avg: '$clickThroughRate' },
        totalClicks: { $sum: '$totalClicks' },
        lastSearched: { $max: '$searchedAt' }
      }
    },
    {
      $project: {
        query: '$_id',
        searchCount: 1,
        uniqueUserCount: { $size: '$uniqueUsers' },
        avgResponseTime: { $round: ['$avgResponseTime', 0] },
        avgClickThroughRate: { $round: ['$avgClickThroughRate', 2] },
        totalClicks: 1,
        lastSearched: 1,
        trendScore: {
          $add: [
            { $multiply: ['$searchCount', 0.6] },
            { $multiply: [{ $size: '$uniqueUsers' }, 0.4] }
          ]
        },
        _id: 0
      }
    },
    { $sort: { trendScore: -1 } },
    { $limit: limit }
  ]);
};

SearchAnalyticsSchema.statics.getSearchPerformanceStats = function(
  days: number = 30,
  groupBy: 'hour' | 'day' | 'week' = 'day'
) {
  const startDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  
  let dateGrouping: any;
  switch (groupBy) {
    case 'hour':
      dateGrouping = {
        year: { $year: '$searchedAt' },
        month: { $month: '$searchedAt' },
        day: { $dayOfMonth: '$searchedAt' },
        hour: { $hour: '$searchedAt' }
      };
      break;
    case 'week':
      dateGrouping = {
        year: { $year: '$searchedAt' },
        week: { $week: '$searchedAt' }
      };
      break;
    case 'day':
    default:
      dateGrouping = {
        year: { $year: '$searchedAt' },
        month: { $month: '$searchedAt' },
        day: { $dayOfMonth: '$searchedAt' }
      };
  }
  
  return this.aggregate([
    {
      $match: {
        searchedAt: { $gte: startDate },
        isValid: true,
        isBot: false
      }
    },
    {
      $group: {
        _id: dateGrouping,
        totalSearches: { $sum: 1 },
        avgResponseTime: { $avg: '$performance.responseTime' },
        avgCacheHitRate: { $avg: '$performance.cacheHitRate' },
        avgClickThroughRate: { $avg: '$clickThroughRate' },
        errorCount: {
          $sum: { $cond: ['$performance.errorOccurred', 1, 0] }
        },
        uniqueUsers: { $addToSet: '$userId' },
        totalClicks: { $sum: '$totalClicks' }
      }
    },
    {
      $project: {
        date: '$_id',
        totalSearches: 1,
        avgResponseTime: { $round: ['$avgResponseTime', 0] },
        avgCacheHitRate: { $round: ['$avgCacheHitRate', 2] },
        avgClickThroughRate: { $round: ['$avgClickThroughRate', 2] },
        errorRate: {
          $round: [
            { $multiply: [{ $divide: ['$errorCount', '$totalSearches'] }, 100] },
            2
          ]
        },
        uniqueUserCount: { $size: '$uniqueUsers' },
        totalClicks: 1,
        _id: 0
      }
    },
    { $sort: { 'date.year': 1, 'date.month': 1, 'date.day': 1, 'date.hour': 1 } }
  ]);
};

SearchAnalyticsSchema.statics.getPopularClickTargets = function(
  days: number = 7,
  limit: number = 20
) {
  const startDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  
  return this.aggregate([
    {
      $match: {
        searchedAt: { $gte: startDate },
        isValid: true,
        isBot: false,
        totalClicks: { $gt: 0 }
      }
    },
    { $unwind: '$clickThroughData' },
    {
      $group: {
        _id: {
          personId: '$clickThroughData.personId',
          personName: '$clickThroughData.personName'
        },
        clickCount: { $sum: 1 },
        avgRank: { $avg: '$clickThroughData.rank' },
        avgTimeToClick: { $avg: '$clickThroughData.timeToClick' },
        uniqueSearches: { $addToSet: '$searchId' },
        lastClicked: { $max: '$clickThroughData.clickedAt' }
      }
    },
    {
      $project: {
        personId: '$_id.personId',
        personName: '$_id.personName',
        clickCount: 1,
        avgRank: { $round: ['$avgRank', 1] },
        avgTimeToClick: { $round: ['$avgTimeToClick', 0] },
        uniqueSearchCount: { $size: '$uniqueSearches' },
        lastClicked: 1,
        _id: 0
      }
    },
    { $sort: { clickCount: -1 } },
    { $limit: limit }
  ]);
};

SearchAnalyticsSchema.statics.getUserSearchBehavior = function(
  userId: mongoose.Types.ObjectId,
  days: number = 30
) {
  const startDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  
  return this.aggregate([
    {
      $match: {
        userId,
        searchedAt: { $gte: startDate },
        isValid: true
      }
    },
    {
      $group: {
        _id: null,
        totalSearches: { $sum: 1 },
        uniqueQueries: { $addToSet: '$normalizedQuery' },
        avgResponseTime: { $avg: '$performance.responseTime' },
        avgClickThroughRate: { $avg: '$clickThroughRate' },
        totalTimeSpent: { $sum: '$timeSpentOnResults' },
        totalClicks: { $sum: '$totalClicks' },
        searchTypes: { $push: '$searchType' },
        deviceTypes: { $push: '$deviceType' }
      }
    },
    {
      $project: {
        totalSearches: 1,
        uniqueQueryCount: { $size: '$uniqueQueries' },
        avgResponseTime: { $round: ['$avgResponseTime', 0] },
        avgClickThroughRate: { $round: ['$avgClickThroughRate', 2] },
        totalTimeSpentMinutes: { $round: [{ $divide: ['$totalTimeSpent', 60] }, 1] },
        totalClicks: 1,
        avgClicksPerSearch: {
          $round: [{ $divide: ['$totalClicks', '$totalSearches'] }, 2]
        },
        searchTypeDistribution: {
          $arrayToObject: {
            $map: {
              input: { $setUnion: ['$searchTypes', []] },
              as: 'type',
              in: {
                k: '$$type',
                v: {
                  $size: {
                    $filter: {
                      input: '$searchTypes',
                      cond: { $eq: ['$$this', '$$type'] }
                    }
                  }
                }
              }
            }
          }
        },
        deviceTypeDistribution: {
          $arrayToObject: {
            $map: {
              input: { $setUnion: ['$deviceTypes', []] },
              as: 'device',
              in: {
                k: '$$device',
                v: {
                  $size: {
                    $filter: {
                      input: '$deviceTypes',
                      cond: { $eq: ['$$this', '$$device'] }
                    }
                  }
                }
              }
            }
          }
        },
        _id: 0
      }
    }
  ]);
};

SearchAnalyticsSchema.statics.cleanupOldAnalytics = function(retentionDays: number = 90) {
  const cutoffDate = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);
  
  return this.deleteMany({
    searchedAt: { $lt: cutoffDate }
  });
};

export const SearchAnalytics = mongoose.model<ISearchAnalytics>('SearchAnalytics', SearchAnalyticsSchema);