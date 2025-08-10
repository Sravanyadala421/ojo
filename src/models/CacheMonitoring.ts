import mongoose, { Schema, Document } from 'mongoose';

// Cache performance metrics interface
interface ICachePerformance {
  hits: number;
  misses: number;
  hitRate: number;
  avgResponseTime: number;
  totalRequests: number;
  errorCount: number;
}

// Cache memory usage interface
interface ICacheMemoryUsage {
  redisMemoryUsed: number; // in bytes
  mongoStorageUsed: number; // in bytes
  totalKeys: number;
  avgKeySize: number;
  compressionRatio: number;
}

// Cache warming statistics interface
interface ICacheWarmingStats {
  jobsScheduled: number;
  jobsCompleted: number;
  jobsFailed: number;
  avgWarmingTime: number;
  lastWarmingRun: Date;
}

// Main CacheMonitoring interface
export interface ICacheMonitoring extends Document {
  // Time period for these statistics
  period: 'hourly' | 'daily' | 'weekly' | 'monthly';
  periodStart: Date;
  periodEnd: Date;
  
  // Performance metrics
  performance: ICachePerformance;
  
  // Memory usage statistics
  memoryUsage: ICacheMemoryUsage;
  
  // Cache warming statistics
  warmingStats: ICacheWarmingStats;
  
  // Key type breakdown
  keyTypeStats: Array<{
    keyType: string;
    count: number;
    hitRate: number;
    avgSize: number;
    totalHits: number;
  }>;
  
  // Top performing keys
  topKeys: Array<{
    key: string;
    keyType: string;
    hits: number;
    avgResponseTime: number;
    lastAccessed: Date;
  }>;
  
  // Cache invalidation statistics
  invalidationStats: {
    totalInvalidations: number;
    byPattern: number;
    byTags: number;
    byExpiration: number;
    manual: number;
  };
  
  // System health indicators
  healthMetrics: {
    redisConnectionStatus: 'healthy' | 'degraded' | 'down';
    mongoConnectionStatus: 'healthy' | 'degraded' | 'down';
    overallHealth: 'healthy' | 'warning' | 'critical';
    alerts: Array<{
      type: 'performance' | 'memory' | 'connection' | 'error';
      message: string;
      severity: 'low' | 'medium' | 'high' | 'critical';
      timestamp: Date;
    }>;
  };
  
  // Metadata
  createdAt: Date;
  updatedAt: Date;
}

// Cache performance sub-schema
const CachePerformanceSchema = new Schema<ICachePerformance>({
  hits: { type: Number, required: true, min: 0 },
  misses: { type: Number, required: true, min: 0 },
  hitRate: { type: Number, required: true, min: 0, max: 100 },
  avgResponseTime: { type: Number, required: true, min: 0 },
  totalRequests: { type: Number, required: true, min: 0 },
  errorCount: { type: Number, required: true, min: 0 }
}, { _id: false });

// Cache memory usage sub-schema
const CacheMemoryUsageSchema = new Schema<ICacheMemoryUsage>({
  redisMemoryUsed: { type: Number, required: true, min: 0 },
  mongoStorageUsed: { type: Number, required: true, min: 0 },
  totalKeys: { type: Number, required: true, min: 0 },
  avgKeySize: { type: Number, required: true, min: 0 },
  compressionRatio: { type: Number, min: 0, max: 1 }
}, { _id: false });

// Cache warming statistics sub-schema
const CacheWarmingStatsSchema = new Schema<ICacheWarmingStats>({
  jobsScheduled: { type: Number, required: true, min: 0 },
  jobsCompleted: { type: Number, required: true, min: 0 },
  jobsFailed: { type: Number, required: true, min: 0 },
  avgWarmingTime: { type: Number, required: true, min: 0 },
  lastWarmingRun: { type: Date, required: true }
}, { _id: false });

// Key type statistics sub-schema
const KeyTypeStatsSchema = new Schema({
  keyType: { type: String, required: true, trim: true },
  count: { type: Number, required: true, min: 0 },
  hitRate: { type: Number, required: true, min: 0, max: 100 },
  avgSize: { type: Number, required: true, min: 0 },
  totalHits: { type: Number, required: true, min: 0 }
}, { _id: false });

// Top keys sub-schema
const TopKeysSchema = new Schema({
  key: { type: String, required: true, trim: true },
  keyType: { type: String, required: true, trim: true },
  hits: { type: Number, required: true, min: 0 },
  avgResponseTime: { type: Number, required: true, min: 0 },
  lastAccessed: { type: Date, required: true }
}, { _id: false });

// Invalidation statistics sub-schema
const InvalidationStatsSchema = new Schema({
  totalInvalidations: { type: Number, required: true, min: 0 },
  byPattern: { type: Number, required: true, min: 0 },
  byTags: { type: Number, required: true, min: 0 },
  byExpiration: { type: Number, required: true, min: 0 },
  manual: { type: Number, required: true, min: 0 }
}, { _id: false });

// Health alerts sub-schema
const HealthAlertsSchema = new Schema({
  type: { 
    type: String, 
    required: true,
    enum: ['performance', 'memory', 'connection', 'error']
  },
  message: { type: String, required: true, trim: true },
  severity: { 
    type: String, 
    required: true,
    enum: ['low', 'medium', 'high', 'critical']
  },
  timestamp: { type: Date, required: true, default: Date.now }
}, { _id: false });

// Health metrics sub-schema
const HealthMetricsSchema = new Schema({
  redisConnectionStatus: { 
    type: String, 
    required: true,
    enum: ['healthy', 'degraded', 'down']
  },
  mongoConnectionStatus: { 
    type: String, 
    required: true,
    enum: ['healthy', 'degraded', 'down']
  },
  overallHealth: { 
    type: String, 
    required: true,
    enum: ['healthy', 'warning', 'critical']
  },
  alerts: [HealthAlertsSchema]
}, { _id: false });

// Main CacheMonitoring schema
const CacheMonitoringSchema = new Schema<ICacheMonitoring>({
  // Time period for these statistics
  period: { 
    type: String, 
    required: true,
    enum: ['hourly', 'daily', 'weekly', 'monthly'],
    index: true
  },
  periodStart: { type: Date, required: true, index: true },
  periodEnd: { type: Date, required: true, index: true },
  
  // Performance metrics
  performance: { type: CachePerformanceSchema, required: true },
  
  // Memory usage statistics
  memoryUsage: { type: CacheMemoryUsageSchema, required: true },
  
  // Cache warming statistics
  warmingStats: { type: CacheWarmingStatsSchema, required: true },
  
  // Key type breakdown
  keyTypeStats: [KeyTypeStatsSchema],
  
  // Top performing keys
  topKeys: [TopKeysSchema],
  
  // Cache invalidation statistics
  invalidationStats: { type: InvalidationStatsSchema, required: true },
  
  // System health indicators
  healthMetrics: { type: HealthMetricsSchema, required: true }
}, {
  timestamps: true,
  collection: 'cache_monitoring'
});

// Indexes for performance
CacheMonitoringSchema.index({ period: 1, periodStart: -1 });
CacheMonitoringSchema.index({ periodStart: -1, periodEnd: -1 });
CacheMonitoringSchema.index({ 'healthMetrics.overallHealth': 1, createdAt: -1 });
CacheMonitoringSchema.index({ createdAt: -1 });

// Compound indexes
CacheMonitoringSchema.index({ period: 1, 'healthMetrics.overallHealth': 1, createdAt: -1 });

// Static methods
CacheMonitoringSchema.statics.getLatestStats = function(period: string = 'daily') {
  return this.findOne({ period })
    .sort({ createdAt: -1 });
};

CacheMonitoringSchema.statics.getStatsForPeriod = function(
  period: string,
  startDate: Date,
  endDate: Date
) {
  return this.find({
    period,
    periodStart: { $gte: startDate },
    periodEnd: { $lte: endDate }
  }).sort({ periodStart: 1 });
};

CacheMonitoringSchema.statics.getHealthAlerts = function(
  severity?: string,
  limit: number = 50
) {
  const pipeline: any[] = [
    { $unwind: '$healthMetrics.alerts' },
    { $sort: { 'healthMetrics.alerts.timestamp': -1 } }
  ];
  
  if (severity) {
    pipeline.splice(1, 0, {
      $match: { 'healthMetrics.alerts.severity': severity }
    });
  }
  
  pipeline.push({ $limit: limit });
  
  return this.aggregate(pipeline);
};

CacheMonitoringSchema.statics.getPerformanceTrend = function(
  days: number = 7,
  period: string = 'daily'
) {
  const startDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  
  return this.find({
    period,
    periodStart: { $gte: startDate }
  })
  .select('periodStart performance.hitRate performance.avgResponseTime performance.totalRequests')
  .sort({ periodStart: 1 });
};

CacheMonitoringSchema.statics.getMemoryUsageTrend = function(
  days: number = 7,
  period: string = 'daily'
) {
  const startDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  
  return this.find({
    period,
    periodStart: { $gte: startDate }
  })
  .select('periodStart memoryUsage.redisMemoryUsed memoryUsage.mongoStorageUsed memoryUsage.totalKeys')
  .sort({ periodStart: 1 });
};

CacheMonitoringSchema.statics.getTopPerformingKeys = function(
  period: string = 'daily',
  limit: number = 20
) {
  return this.aggregate([
    { $match: { period } },
    { $sort: { createdAt: -1 } },
    { $limit: 1 },
    { $unwind: '$topKeys' },
    { $sort: { 'topKeys.hits': -1 } },
    { $limit: limit },
    { $replaceRoot: { newRoot: '$topKeys' } }
  ]);
};

CacheMonitoringSchema.statics.cleanup = function(retentionDays: number = 90) {
  const cutoffDate = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);
  
  return this.deleteMany({
    createdAt: { $lt: cutoffDate }
  });
};

export const CacheMonitoring = mongoose.model<ICacheMonitoring>('CacheMonitoring', CacheMonitoringSchema);