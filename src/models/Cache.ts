import mongoose, { Schema, Document } from 'mongoose';

// Cache entry metadata interface
interface ICacheMetadata {
  source: string;
  fetchedAt: Date;
  expiresAt: Date;
  hitCount: number;
  lastHit?: Date;
  size: number; // in bytes
  compressionRatio?: number;
}

// Cache statistics interface
interface ICacheStats {
  totalHits: number;
  totalMisses: number;
  hitRate: number;
  avgResponseTime: number;
  lastCalculated: Date;
}

// Main Cache interface for MongoDB fallback storage
export interface ICache extends Document {
  // Cache identification
  key: string;
  keyHash: string;
  keyType: 'person' | 'search' | 'api' | 'image' | 'stats';
  
  // Cache data
  data: any;
  compressedData?: Buffer;
  isCompressed: boolean;
  
  // Cache metadata
  metadata: ICacheMetadata;
  
  // Cache behavior
  ttl: number; // Time to live in seconds
  priority: 'low' | 'medium' | 'high' | 'critical';
  tags: string[];
  
  // Performance tracking
  accessCount: number;
  lastAccessed?: Date;
  averageAccessTime: number;
  
  // Cache warming
  isWarm: boolean;
  warmingSchedule?: {
    frequency: 'hourly' | 'daily' | 'weekly';
    nextWarm: Date;
    lastWarmed?: Date;
  };
  
  // Metadata
  createdAt: Date;
  updatedAt: Date;
  isActive: boolean;
}

// Cache metadata sub-schema
const CacheMetadataSchema = new Schema<ICacheMetadata>({
  source: { type: String, required: true, trim: true },
  fetchedAt: { type: Date, required: true, default: Date.now },
  expiresAt: { type: Date, required: true },
  hitCount: { type: Number, default: 0, min: 0 },
  lastHit: { type: Date },
  size: { type: Number, required: true, min: 0 },
  compressionRatio: { type: Number, min: 0, max: 1 }
}, { _id: false });

// Cache warming schedule sub-schema
const WarmingScheduleSchema = new Schema({
  frequency: { 
    type: String, 
    enum: ['hourly', 'daily', 'weekly'], 
    required: true 
  },
  nextWarm: { type: Date, required: true },
  lastWarmed: { type: Date }
}, { _id: false });

// Main Cache schema
const CacheSchema = new Schema<ICache>({
  // Cache identification
  key: { 
    type: String, 
    required: true, 
    unique: true, 
    trim: true,
    index: true
  },
  keyHash: { 
    type: String, 
    required: true, 
    unique: true,
    index: true
  },
  keyType: { 
    type: String, 
    required: true,
    enum: ['person', 'search', 'api', 'image', 'stats'],
    index: true
  },
  
  // Cache data
  data: { type: Schema.Types.Mixed },
  compressedData: { type: Buffer },
  isCompressed: { type: Boolean, default: false },
  
  // Cache metadata
  metadata: { type: CacheMetadataSchema, required: true },
  
  // Cache behavior
  ttl: { type: Number, required: true, min: 1 },
  priority: { 
    type: String, 
    enum: ['low', 'medium', 'high', 'critical'], 
    default: 'medium',
    index: true
  },
  tags: [{ type: String, trim: true, lowercase: true }],
  
  // Performance tracking
  accessCount: { type: Number, default: 0, min: 0 },
  lastAccessed: { type: Date },
  averageAccessTime: { type: Number, default: 0, min: 0 },
  
  // Cache warming
  isWarm: { type: Boolean, default: false },
  warmingSchedule: { type: WarmingScheduleSchema },
  
  // Metadata
  isActive: { type: Boolean, default: true }
}, {
  timestamps: true,
  collection: 'cache_entries'
});

// Indexes for performance
CacheSchema.index({ key: 1 });
CacheSchema.index({ keyHash: 1 });
CacheSchema.index({ keyType: 1, priority: -1 });
CacheSchema.index({ 'metadata.expiresAt': 1 });
CacheSchema.index({ tags: 1 });
CacheSchema.index({ isWarm: 1, 'warmingSchedule.nextWarm': 1 });
CacheSchema.index({ priority: -1, accessCount: -1 });
CacheSchema.index({ createdAt: -1 });

// Compound indexes
CacheSchema.index({ keyType: 1, isActive: 1, 'metadata.expiresAt': 1 });
CacheSchema.index({ priority: -1, 'metadata.expiresAt': 1 });

// Pre-save middleware
CacheSchema.pre('save', function(next) {
  // Generate key hash if not provided
  if (!this.keyHash) {
    this.keyHash = require('crypto')
      .createHash('sha256')
      .update(this.key)
      .digest('hex');
  }
  
  // Calculate data size
  if (this.isModified('data') || this.isModified('compressedData')) {
    if (this.isCompressed && this.compressedData) {
      this.metadata.size = this.compressedData.length;
      if (this.data) {
        const originalSize = Buffer.byteLength(JSON.stringify(this.data));
        this.metadata.compressionRatio = this.metadata.size / originalSize;
      }
    } else if (this.data) {
      this.metadata.size = Buffer.byteLength(JSON.stringify(this.data));
    }
  }
  
  next();
});

// Instance methods
CacheSchema.methods.isExpired = function(): boolean {
  return new Date() > this.metadata.expiresAt;
};

CacheSchema.methods.hit = function(): Promise<ICache> {
  this.accessCount += 1;
  this.lastAccessed = new Date();
  this.metadata.hitCount += 1;
  this.metadata.lastHit = new Date();
  return this.save();
};

CacheSchema.methods.extend = function(additionalSeconds: number): Promise<ICache> {
  this.metadata.expiresAt = new Date(this.metadata.expiresAt.getTime() + additionalSeconds * 1000);
  return this.save();
};

CacheSchema.methods.refresh = function(newData: any, ttlSeconds?: number): Promise<ICache> {
  this.data = newData;
  this.metadata.fetchedAt = new Date();
  if (ttlSeconds) {
    this.ttl = ttlSeconds;
    this.metadata.expiresAt = new Date(Date.now() + ttlSeconds * 1000);
  }
  return this.save();
};

CacheSchema.methods.scheduleWarming = function(frequency: 'hourly' | 'daily' | 'weekly'): Promise<ICache> {
  const now = new Date();
  let nextWarm: Date;
  
  switch (frequency) {
    case 'hourly':
      nextWarm = new Date(now.getTime() + 60 * 60 * 1000);
      break;
    case 'daily':
      nextWarm = new Date(now.getTime() + 24 * 60 * 60 * 1000);
      break;
    case 'weekly':
      nextWarm = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
      break;
  }
  
  this.isWarm = true;
  this.warmingSchedule = {
    frequency,
    nextWarm,
    lastWarmed: now
  };
  
  return this.save();
};

// Static methods
CacheSchema.statics.findByKey = function(key: string) {
  return this.findOne({ key, isActive: true });
};

CacheSchema.statics.findByKeyHash = function(keyHash: string) {
  return this.findOne({ keyHash, isActive: true });
};

CacheSchema.statics.findExpired = function() {
  return this.find({
    'metadata.expiresAt': { $lt: new Date() },
    isActive: true
  });
};

CacheSchema.statics.findByType = function(keyType: string, limit: number = 100) {
  return this.find({ keyType, isActive: true })
    .sort({ priority: -1, accessCount: -1 })
    .limit(limit);
};

CacheSchema.statics.findByTags = function(tags: string[]) {
  return this.find({
    tags: { $in: tags },
    isActive: true,
    'metadata.expiresAt': { $gt: new Date() }
  });
};

CacheSchema.statics.findDueForWarming = function() {
  return this.find({
    isWarm: true,
    'warmingSchedule.nextWarm': { $lte: new Date() },
    isActive: true
  });
};

CacheSchema.statics.getStats = function(keyType?: string) {
  const matchStage: any = { isActive: true };
  if (keyType) {
    matchStage.keyType = keyType;
  }
  
  return this.aggregate([
    { $match: matchStage },
    {
      $group: {
        _id: keyType ? '$keyType' : null,
        totalEntries: { $sum: 1 },
        totalHits: { $sum: '$accessCount' },
        totalSize: { $sum: '$metadata.size' },
        avgTTL: { $avg: '$ttl' },
        avgAccessCount: { $avg: '$accessCount' },
        expiredCount: {
          $sum: {
            $cond: [
              { $lt: ['$metadata.expiresAt', new Date()] },
              1,
              0
            ]
          }
        },
        warmEntries: { $sum: { $cond: ['$isWarm', 1, 0] } },
        priorityDistribution: {
          $push: '$priority'
        }
      }
    },
    {
      $project: {
        totalEntries: 1,
        totalHits: 1,
        totalSizeMB: { $round: [{ $divide: ['$totalSize', 1048576] }, 2] },
        avgTTL: { $round: ['$avgTTL', 0] },
        avgAccessCount: { $round: ['$avgAccessCount', 2] },
        expiredCount: 1,
        warmEntries: 1,
        expiredPercentage: {
          $round: [
            { $multiply: [{ $divide: ['$expiredCount', '$totalEntries'] }, 100] },
            2
          ]
        }
      }
    }
  ]);
};

CacheSchema.statics.cleanup = function(options: {
  removeExpired?: boolean;
  removeLowPriority?: boolean;
  maxAge?: number; // in days
} = {}) {
  const conditions: any[] = [];
  
  if (options.removeExpired) {
    conditions.push({ 'metadata.expiresAt': { $lt: new Date() } });
  }
  
  if (options.removeLowPriority) {
    conditions.push({ priority: 'low', accessCount: { $lt: 5 } });
  }
  
  if (options.maxAge) {
    const cutoffDate = new Date(Date.now() - options.maxAge * 24 * 60 * 60 * 1000);
    conditions.push({ createdAt: { $lt: cutoffDate } });
  }
  
  if (conditions.length === 0) {
    return Promise.resolve({ deletedCount: 0 });
  }
  
  return this.deleteMany({ $or: conditions });
};

export const Cache = mongoose.model<ICache>('Cache', CacheSchema);