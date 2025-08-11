import mongoose, { Schema, Document } from 'mongoose';

// Trending search data interface
interface ITrendingSearchData {
  query: string;
  normalizedQuery: string;
  searchCount: number;
  uniqueUserCount: number;
  avgResponseTime: number;
  avgClickThroughRate: number;
  totalClicks: number;
  trendScore: number;
  lastSearched: Date;
  growthRate?: number; // percentage change from previous period
}

// Main TrendingSearch interface
export interface ITrendingSearch extends Document {
  // Time period identification
  period: 'hourly' | 'daily' | 'weekly';
  periodStart: Date;
  periodEnd: Date;
  
  // Trending data
  trendingSearches: ITrendingSearchData[];
  
  // Metadata
  totalSearches: number;
  uniqueUsers: number;
  calculatedAt: Date;
  isActive: boolean;
  
  // Geographic breakdown (optional)
  geographicBreakdown?: {
    country: string;
    searchCount: number;
    percentage: number;
  }[];
  
  // Device breakdown (optional)
  deviceBreakdown?: {
    deviceType: string;
    searchCount: number;
    percentage: number;
  }[];
}

// Trending search data sub-schema
const TrendingSearchDataSchema = new Schema<ITrendingSearchData>({
  query: { type: String, required: true, trim: true },
  normalizedQuery: { type: String, required: true, trim: true, lowercase: true },
  searchCount: { type: Number, required: true, min: 0 },
  uniqueUserCount: { type: Number, required: true, min: 0 },
  avgResponseTime: { type: Number, required: true, min: 0 },
  avgClickThroughRate: { type: Number, required: true, min: 0, max: 100 },
  totalClicks: { type: Number, required: true, min: 0 },
  trendScore: { type: Number, required: true, min: 0 },
  lastSearched: { type: Date, required: true },
  growthRate: { type: Number }
}, { _id: false });

// Geographic breakdown sub-schema
const GeographicBreakdownSchema = new Schema({
  country: { type: String, required: true, trim: true },
  searchCount: { type: Number, required: true, min: 0 },
  percentage: { type: Number, required: true, min: 0, max: 100 }
}, { _id: false });

// Device breakdown sub-schema
const DeviceBreakdownSchema = new Schema({
  deviceType: { 
    type: String, 
    required: true,
    enum: ['desktop', 'mobile', 'tablet', 'unknown']
  },
  searchCount: { type: Number, required: true, min: 0 },
  percentage: { type: Number, required: true, min: 0, max: 100 }
}, { _id: false });

// Main TrendingSearch schema
const TrendingSearchSchema = new Schema<ITrendingSearch>({
  // Time period identification
  period: { 
    type: String, 
    required: true,
    enum: ['hourly', 'daily', 'weekly'],
    index: true
  },
  periodStart: { type: Date, required: true, index: true },
  periodEnd: { type: Date, required: true, index: true },
  
  // Trending data
  trendingSearches: [TrendingSearchDataSchema],
  
  // Metadata
  totalSearches: { type: Number, required: true, min: 0 },
  uniqueUsers: { type: Number, required: true, min: 0 },
  calculatedAt: { type: Date, required: true, default: Date.now },
  isActive: { type: Boolean, default: true, index: true },
  
  // Geographic breakdown
  geographicBreakdown: [GeographicBreakdownSchema],
  
  // Device breakdown
  deviceBreakdown: [DeviceBreakdownSchema]
}, {
  timestamps: true,
  collection: 'trending_searches'
});

// Compound indexes for efficient queries
TrendingSearchSchema.index({ period: 1, periodStart: -1, isActive: 1 });
TrendingSearchSchema.index({ period: 1, calculatedAt: -1 });
TrendingSearchSchema.index({ periodStart: -1, periodEnd: -1 });

// TTL index to automatically delete old trending data (30 days)
TrendingSearchSchema.index({ calculatedAt: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 });

// Instance methods
TrendingSearchSchema.methods.getTopTrending = function(limit: number = 10): ITrendingSearchData[] {
  return this.trendingSearches
    .sort((a, b) => b.trendScore - a.trendScore)
    .slice(0, limit);
};

TrendingSearchSchema.methods.getByQuery = function(query: string): ITrendingSearchData | undefined {
  const normalizedQuery = query.toLowerCase().trim().replace(/[^\w\s]/g, '').replace(/\s+/g, ' ');
  return this.trendingSearches.find(item => item.normalizedQuery === normalizedQuery);
};

TrendingSearchSchema.methods.addTrendingSearch = function(data: ITrendingSearchData): void {
  // Remove existing entry for the same query if it exists
  this.trendingSearches = this.trendingSearches.filter(
    item => item.normalizedQuery !== data.normalizedQuery
  );
  
  // Add new entry
  this.trendingSearches.push(data);
  
  // Sort by trend score and keep top 50
  this.trendingSearches = this.trendingSearches
    .sort((a, b) => b.trendScore - a.trendScore)
    .slice(0, 50);
};

// Static methods
TrendingSearchSchema.statics.getCurrentTrending = function(
  period: 'hourly' | 'daily' | 'weekly' = 'daily',
  limit: number = 10
) {
  return this.findOne({
    period,
    isActive: true
  })
  .sort({ periodStart: -1 })
  .then((doc: ITrendingSearch | null) => {
    if (!doc) return [];
    return doc.getTopTrending(limit);
  });
};

TrendingSearchSchema.statics.getTrendingForPeriod = function(
  period: 'hourly' | 'daily' | 'weekly',
  startDate: Date,
  endDate: Date,
  limit: number = 10
) {
  return this.find({
    period,
    periodStart: { $gte: startDate },
    periodEnd: { $lte: endDate },
    isActive: true
  })
  .sort({ periodStart: -1 })
  .limit(limit);
};

TrendingSearchSchema.statics.getHistoricalTrending = function(
  query: string,
  period: 'hourly' | 'daily' | 'weekly' = 'daily',
  days: number = 30
) {
  const normalizedQuery = query.toLowerCase().trim().replace(/[^\w\s]/g, '').replace(/\s+/g, ' ');
  const startDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  
  return this.find({
    period,
    periodStart: { $gte: startDate },
    isActive: true,
    'trendingSearches.normalizedQuery': normalizedQuery
  })
  .sort({ periodStart: -1 })
  .then((docs: ITrendingSearch[]) => {
    return docs.map(doc => {
      const trendingData = doc.trendingSearches.find(
        item => item.normalizedQuery === normalizedQuery
      );
      return {
        period: doc.period,
        periodStart: doc.periodStart,
        periodEnd: doc.periodEnd,
        data: trendingData
      };
    }).filter(item => item.data);
  });
};

TrendingSearchSchema.statics.createOrUpdateTrending = async function(
  period: 'hourly' | 'daily' | 'weekly',
  periodStart: Date,
  periodEnd: Date,
  trendingData: ITrendingSearchData[],
  metadata: {
    totalSearches: number;
    uniqueUsers: number;
    geographicBreakdown?: any[];
    deviceBreakdown?: any[];
  }
) {
  // Try to find existing document for this period
  let doc = await this.findOne({
    period,
    periodStart,
    periodEnd
  });
  
  if (doc) {
    // Update existing document
    doc.trendingSearches = trendingData;
    doc.totalSearches = metadata.totalSearches;
    doc.uniqueUsers = metadata.uniqueUsers;
    doc.calculatedAt = new Date();
    doc.isActive = true;
    
    if (metadata.geographicBreakdown) {
      doc.geographicBreakdown = metadata.geographicBreakdown;
    }
    
    if (metadata.deviceBreakdown) {
      doc.deviceBreakdown = metadata.deviceBreakdown;
    }
    
    return await doc.save();
  } else {
    // Create new document
    return await this.create({
      period,
      periodStart,
      periodEnd,
      trendingSearches: trendingData,
      totalSearches: metadata.totalSearches,
      uniqueUsers: metadata.uniqueUsers,
      calculatedAt: new Date(),
      isActive: true,
      geographicBreakdown: metadata.geographicBreakdown,
      deviceBreakdown: metadata.deviceBreakdown
    });
  }
};

TrendingSearchSchema.statics.deactivateOldTrending = function(
  period: 'hourly' | 'daily' | 'weekly',
  cutoffDate: Date
) {
  return this.updateMany(
    {
      period,
      periodStart: { $lt: cutoffDate },
      isActive: true
    },
    {
      $set: { isActive: false }
    }
  );
};

TrendingSearchSchema.statics.cleanupOldTrending = function(retentionDays: number = 30) {
  const cutoffDate = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);
  
  return this.deleteMany({
    calculatedAt: { $lt: cutoffDate }
  });
};

export const TrendingSearch = mongoose.model<ITrendingSearch>('TrendingSearch', TrendingSearchSchema);