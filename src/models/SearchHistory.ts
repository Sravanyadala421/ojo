import mongoose, { Schema, Document } from 'mongoose';

// Search result item interface
interface ISearchResult {
  personId: string;
  personName: string;
  personSlug: string;
  rank: number;
  clicked: boolean;
  clickedAt?: Date;
}

// Search filters interface
interface ISearchFilters {
  occupation?: string;
  nationality?: string;
  birthYear?: {
    from?: number;
    to?: number;
  };
  hasEducation?: boolean;
  hasCareer?: boolean;
  hasAchievements?: boolean;
}

// Main SearchHistory interface
export interface ISearchHistory extends Document {
  // User reference
  userId: mongoose.Types.ObjectId;
  
  // Search details
  query: string;
  normalizedQuery: string;
  searchType: 'name' | 'occupation' | 'keyword' | 'advanced';
  
  // Search filters applied
  filters: ISearchFilters;
  
  // Search results
  results: ISearchResult[];
  resultCount: number;
  
  // Search metadata
  searchDuration: number; // in milliseconds
  dataSource: 'cache' | 'api' | 'mixed';
  cacheHitRate: number; // percentage of results from cache
  
  // User interaction
  clickedResults: number;
  timeSpentViewing: number; // in seconds
  bookmarkedFromSearch: number;
  
  // Search context
  sessionId?: string;
  userAgent?: string;
  ipAddress?: string;
  referrer?: string;
  
  // Performance metrics
  apiCallsUsed: number;
  cacheLookupsUsed: number;
  
  // Metadata
  searchedAt: Date;
  isDeleted: boolean;
}

// Search result sub-schema
const SearchResultSchema = new Schema<ISearchResult>({
  personId: { type: String, required: true, trim: true },
  personName: { type: String, required: true, trim: true },
  personSlug: { type: String, required: true, trim: true },
  rank: { type: Number, required: true, min: 1 },
  clicked: { type: Boolean, default: false },
  clickedAt: { type: Date }
}, { _id: false });

// Search filters sub-schema
const SearchFiltersSchema = new Schema<ISearchFilters>({
  occupation: { type: String, trim: true },
  nationality: { type: String, trim: true },
  birthYear: {
    from: { type: Number, min: 1800, max: new Date().getFullYear() },
    to: { type: Number, min: 1800, max: new Date().getFullYear() }
  },
  hasEducation: { type: Boolean },
  hasCareer: { type: Boolean },
  hasAchievements: { type: Boolean }
}, { _id: false });

// Main SearchHistory schema
const SearchHistorySchema = new Schema<ISearchHistory>({
  // User reference
  userId: { 
    type: Schema.Types.ObjectId, 
    ref: 'User', 
    required: true,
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
    default: 'name'
  },
  
  // Search filters applied
  filters: { type: SearchFiltersSchema, default: () => ({}) },
  
  // Search results
  results: [SearchResultSchema],
  resultCount: { type: Number, required: true, min: 0 },
  
  // Search metadata
  searchDuration: { type: Number, required: true, min: 0 },
  dataSource: { 
    type: String, 
    required: true,
    enum: ['cache', 'api', 'mixed']
  },
  cacheHitRate: { type: Number, min: 0, max: 100, default: 0 },
  
  // User interaction
  clickedResults: { type: Number, default: 0, min: 0 },
  timeSpentViewing: { type: Number, default: 0, min: 0 },
  bookmarkedFromSearch: { type: Number, default: 0, min: 0 },
  
  // Search context
  sessionId: { type: String, trim: true },
  userAgent: { type: String, trim: true },
  ipAddress: { type: String, trim: true },
  referrer: { type: String, trim: true },
  
  // Performance metrics
  apiCallsUsed: { type: Number, default: 0, min: 0 },
  cacheLookupsUsed: { type: Number, default: 0, min: 0 },
  
  // Metadata
  searchedAt: { type: Date, required: true, default: Date.now },
  isDeleted: { type: Boolean, default: false }
}, {
  timestamps: false, // Using custom searchedAt field
  collection: 'search_history'
});

// Indexes for performance and queries
SearchHistorySchema.index({ userId: 1, searchedAt: -1 });
SearchHistorySchema.index({ userId: 1, normalizedQuery: 1 });
SearchHistorySchema.index({ userId: 1, isDeleted: 1 });
SearchHistorySchema.index({ normalizedQuery: 1, searchedAt: -1 });
SearchHistorySchema.index({ searchType: 1, searchedAt: -1 });
SearchHistorySchema.index({ searchedAt: -1 });
SearchHistorySchema.index({ sessionId: 1 });

// Compound indexes for common queries
SearchHistorySchema.index({ userId: 1, searchType: 1, searchedAt: -1 });
SearchHistorySchema.index({ userId: 1, isDeleted: 1, searchedAt: -1 });

// Pre-save middleware
SearchHistorySchema.pre('save', function(next) {
  // Normalize query for better searching
  if (this.isModified('query')) {
    this.normalizedQuery = this.query
      .toLowerCase()
      .trim()
      .replace(/[^\w\s]/g, '')
      .replace(/\s+/g, ' ');
  }
  
  // Update clicked results count
  this.clickedResults = this.results.filter(result => result.clicked).length;
  
  next();
});

// Instance methods
SearchHistorySchema.methods.markResultClicked = function(personId: string): Promise<ISearchHistory> {
  const result = this.results.find((r: any) => r.personId === personId);
  if (result && !result.clicked) {
    result.clicked = true;
    result.clickedAt = new Date();
    this.clickedResults += 1;
  }
  return this.save();
};

SearchHistorySchema.methods.addBookmarkFromSearch = function(): Promise<ISearchHistory> {
  this.bookmarkedFromSearch += 1;
  return this.save();
};

SearchHistorySchema.methods.updateViewingTime = function(seconds: number): Promise<ISearchHistory> {
  this.timeSpentViewing += seconds;
  return this.save();
};

SearchHistorySchema.methods.softDelete = function(): Promise<ISearchHistory> {
  this.isDeleted = true;
  return this.save();
};

// Static methods
SearchHistorySchema.statics.findByUser = function(userId: mongoose.Types.ObjectId, limit: number = 50) {
  return this.find({ 
    userId, 
    isDeleted: false 
  })
  .sort({ searchedAt: -1 })
  .limit(limit);
};

SearchHistorySchema.statics.findByQuery = function(userId: mongoose.Types.ObjectId, query: string) {
  const normalizedQuery = query.toLowerCase().trim().replace(/[^\w\s]/g, '').replace(/\s+/g, ' ');
  return this.find({ 
    userId, 
    normalizedQuery: { $regex: normalizedQuery, $options: 'i' },
    isDeleted: false 
  })
  .sort({ searchedAt: -1 });
};

SearchHistorySchema.statics.getPopularSearches = function(days: number = 7, limit: number = 10) {
  const startDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  
  return this.aggregate([
    {
      $match: {
        searchedAt: { $gte: startDate },
        isDeleted: false
      }
    },
    {
      $group: {
        _id: '$normalizedQuery',
        count: { $sum: 1 },
        avgResultCount: { $avg: '$resultCount' },
        avgClickRate: { $avg: { $divide: ['$clickedResults', '$resultCount'] } },
        lastSearched: { $max: '$searchedAt' }
      }
    },
    {
      $sort: { count: -1 }
    },
    {
      $limit: limit
    }
  ]);
};

SearchHistorySchema.statics.getUserSearchStats = function(userId: mongoose.Types.ObjectId, days: number = 30) {
  const startDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  
  return this.aggregate([
    {
      $match: {
        userId,
        searchedAt: { $gte: startDate },
        isDeleted: false
      }
    },
    {
      $group: {
        _id: null,
        totalSearches: { $sum: 1 },
        uniqueQueries: { $addToSet: '$normalizedQuery' },
        avgResultsPerSearch: { $avg: '$resultCount' },
        avgClickRate: { $avg: { $divide: ['$clickedResults', '$resultCount'] } },
        totalViewingTime: { $sum: '$timeSpentViewing' },
        avgSearchDuration: { $avg: '$searchDuration' },
        cacheHitRate: { $avg: '$cacheHitRate' }
      }
    },
    {
      $project: {
        _id: 0,
        totalSearches: 1,
        uniqueQueryCount: { $size: '$uniqueQueries' },
        avgResultsPerSearch: { $round: ['$avgResultsPerSearch', 2] },
        avgClickRate: { $round: [{ $multiply: ['$avgClickRate', 100] }, 2] },
        totalViewingTimeMinutes: { $round: [{ $divide: ['$totalViewingTime', 60] }, 2] },
        avgSearchDurationMs: { $round: ['$avgSearchDuration', 0] },
        avgCacheHitRate: { $round: ['$cacheHitRate', 2] }
      }
    }
  ]);
};

SearchHistorySchema.statics.cleanupOldSearches = function(userId: mongoose.Types.ObjectId, retentionDays: number = 365) {
  const cutoffDate = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);
  
  return this.updateMany(
    { 
      userId, 
      searchedAt: { $lt: cutoffDate },
      isDeleted: false
    },
    { 
      $set: { isDeleted: true } 
    }
  );
};

export const SearchHistory = mongoose.model<ISearchHistory>('SearchHistory', SearchHistorySchema);