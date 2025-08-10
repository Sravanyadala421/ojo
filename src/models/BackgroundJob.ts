import mongoose, { Document, Schema } from 'mongoose';

/**
 * Background job status enumeration
 */
export enum JobStatus {
  PENDING = 'pending',
  PROCESSING = 'processing',
  COMPLETED = 'completed',
  FAILED = 'failed',
  RETRYING = 'retrying'
}

/**
 * Background job type enumeration
 */
export enum JobType {
  DATA_REFRESH = 'data_refresh',
  CACHE_WARMING = 'cache_warming',
  INCREMENTAL_UPDATE = 'incremental_update',
  POPULAR_PROFILE_UPDATE = 'popular_profile_update'
}

/**
 * Background job priority enumeration
 */
export enum JobPriority {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical'
}

/**
 * Background job interface
 */
export interface IBackgroundJob extends Document {
  jobId: string;
  type: JobType;
  priority: JobPriority;
  status: JobStatus;
  data: {
    personId?: string;
    personName?: string;
    lastUpdate?: Date;
    incrementalFields?: string[];
    [key: string]: any;
  };
  attempts: number;
  maxAttempts: number;
  scheduledFor: Date;
  startedAt?: Date;
  completedAt?: Date;
  failedAt?: Date;
  error?: string;
  result?: any;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Background job schema
 */
const BackgroundJobSchema = new Schema<IBackgroundJob>({
  jobId: {
    type: String,
    required: true,
    unique: true,
    index: true
  },
  type: {
    type: String,
    enum: Object.values(JobType),
    required: true,
    index: true
  },
  priority: {
    type: String,
    enum: Object.values(JobPriority),
    required: true,
    default: JobPriority.MEDIUM,
    index: true
  },
  status: {
    type: String,
    enum: Object.values(JobStatus),
    required: true,
    default: JobStatus.PENDING,
    index: true
  },
  data: {
    type: Schema.Types.Mixed,
    required: true
  },
  attempts: {
    type: Number,
    required: true,
    default: 0
  },
  maxAttempts: {
    type: Number,
    required: true,
    default: 3
  },
  scheduledFor: {
    type: Date,
    required: true,
    index: true
  },
  startedAt: {
    type: Date,
    index: true
  },
  completedAt: {
    type: Date,
    index: true
  },
  failedAt: {
    type: Date,
    index: true
  },
  error: {
    type: String
  },
  result: {
    type: Schema.Types.Mixed
  }
}, {
  timestamps: true
});

// Compound indexes for efficient querying
BackgroundJobSchema.index({ status: 1, priority: 1, scheduledFor: 1 });
BackgroundJobSchema.index({ type: 1, status: 1 });
BackgroundJobSchema.index({ 'data.personId': 1, type: 1 });

// TTL index to automatically clean up old completed jobs after 7 days
BackgroundJobSchema.index({ completedAt: 1 }, { expireAfterSeconds: 7 * 24 * 60 * 60 });

export const BackgroundJob = mongoose.model<IBackgroundJob>('BackgroundJob', BackgroundJobSchema);