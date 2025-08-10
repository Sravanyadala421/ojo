# Background Data Refresh System

The Background Data Refresh System is a comprehensive solution for automatically updating cached person profile data in the KnowIt application. It implements requirements 6.3 and 7.4 by providing intelligent scheduling, incremental updates, and robust error handling.

## Architecture Overview

The system consists of three main components:

1. **BackgroundJobQueue** - Manages job execution and queuing
2. **DataRefreshScheduler** - Handles automatic scheduling and cron jobs
3. **Enhanced DataAggregator** - Supports incremental updates

## Components

### BackgroundJobQueue

The `BackgroundJobQueue` service manages the execution of background data refresh jobs.

#### Key Features:
- **Job Types**: Data refresh, incremental updates, popular profile updates
- **Priority System**: Critical, High, Medium, Low priority levels
- **Retry Logic**: Exponential backoff with configurable max attempts
- **Concurrency Control**: Configurable maximum concurrent jobs
- **Queue Statistics**: Real-time monitoring of job status

#### Usage Example:
```typescript
import { backgroundJobQueue } from '../services/BackgroundJobQueue';
import { JobPriority } from '../models/BackgroundJob';

// Schedule a data refresh
const jobId = await backgroundJobQueue.scheduleDataRefresh(
  'person-123',
  'John Doe',
  JobPriority.HIGH
);

// Schedule incremental update
const incrementalJobId = await backgroundJobQueue.scheduleIncrementalUpdate(
  'person-123',
  'John Doe',
  ['education', 'career'],
  JobPriority.MEDIUM
);

// Check job status
const status = await backgroundJobQueue.getJobStatus(jobId);
```

### DataRefreshScheduler

The `DataRefreshScheduler` provides automatic scheduling capabilities using cron jobs.

#### Scheduled Tasks:
- **Popular Profiles**: Updates every 6 hours
- **Cache Expiry Check**: Runs every hour
- **Job Cleanup**: Daily at 2 AM

#### Smart Refresh Logic:
- High priority for profiles not updated in 24+ hours
- Medium priority for moderately old profiles
- Low priority for recently updated profiles (scheduled with delay)

#### Usage Example:
```typescript
import { dataRefreshScheduler } from '../services/DataRefreshScheduler';

// Start the scheduler
dataRefreshScheduler.start();

// Schedule smart refresh
const jobId = await dataRefreshScheduler.scheduleSmartRefresh('person-123');

// Schedule immediate refresh
const immediateJobId = await dataRefreshScheduler.scheduleImmediateRefresh(
  'person-456',
  'Jane Smith',
  JobPriority.CRITICAL
);

// Get status
const status = await dataRefreshScheduler.getDetailedStatus();
```

### Enhanced DataAggregator

The `DataAggregator` has been enhanced to support incremental updates.

#### Incremental Update Features:
- **Selective Source Fetching**: Only fetch from required APIs
- **Field-Specific Processing**: Update only requested fields
- **Source Mapping**: Intelligent mapping of fields to data sources
- **Fallback Handling**: Graceful degradation on partial failures

#### Field-to-Source Mapping:
- `biographical` → Wikipedia
- `education` → LinkedIn, Academic APIs
- `career` → LinkedIn, News APIs
- `achievements` → Academic, News, LinkedIn APIs
- `timeline` → All sources (requires full processing)

## Database Schema

### BackgroundJob Model

```typescript
interface IBackgroundJob {
  jobId: string;
  type: JobType;
  priority: JobPriority;
  status: JobStatus;
  data: {
    personId?: string;
    personName?: string;
    lastUpdate?: Date;
    incrementalFields?: string[];
  };
  attempts: number;
  maxAttempts: number;
  scheduledFor: Date;
  startedAt?: Date;
  completedAt?: Date;
  failedAt?: Date;
  error?: string;
  result?: any;
}
```

### Job Types
- `DATA_REFRESH` - Full profile refresh
- `INCREMENTAL_UPDATE` - Partial field updates
- `POPULAR_PROFILE_UPDATE` - High-priority popular profiles
- `CACHE_WARMING` - Preemptive cache population

### Job Priorities
- `CRITICAL` - Immediate processing
- `HIGH` - Process before medium/low
- `MEDIUM` - Standard priority
- `LOW` - Process when resources available

### Job Statuses
- `PENDING` - Waiting to be processed
- `PROCESSING` - Currently being executed
- `COMPLETED` - Successfully finished
- `FAILED` - Failed after max attempts
- `RETRYING` - Failed but will retry

## Configuration

### Environment Variables

```bash
# Job processing configuration
BACKGROUND_JOB_PROCESSING_INTERVAL=5000  # 5 seconds
BACKGROUND_JOB_MAX_CONCURRENT=3          # Max concurrent jobs
BACKGROUND_JOB_REQUEST_TIMEOUT=30000     # 30 seconds

# Retry configuration
BACKGROUND_JOB_MAX_ATTEMPTS=3            # Max retry attempts
BACKGROUND_JOB_BACKOFF_BASE=1000         # Base backoff delay (ms)
BACKGROUND_JOB_BACKOFF_MAX=300000        # Max backoff delay (5 minutes)

# Cleanup configuration
BACKGROUND_JOB_CLEANUP_DAYS=7            # Clean jobs older than 7 days
```

### Scheduler Configuration

```typescript
// Cron schedules
const schedules = {
  popularProfiles: '0 */6 * * *',    // Every 6 hours
  cacheExpiry: '0 * * * *',          // Every hour
  cleanup: '0 2 * * *'               // Daily at 2 AM
};
```

## Monitoring and Observability

### Queue Statistics

```typescript
const stats = await backgroundJobQueue.getQueueStats();
// Returns:
// {
//   pending: 5,
//   processing: 2,
//   completed: 100,
//   failed: 3,
//   retrying: 1
// }
```

### Scheduler Status

```typescript
const status = await dataRefreshScheduler.getDetailedStatus();
// Returns:
// {
//   isRunning: true,
//   scheduledTasks: ['popular-profiles', 'cache-expiry', 'cleanup'],
//   queueStats: { ... }
// }
```

### Logging

The system provides comprehensive logging:
- Job scheduling events
- Processing start/completion
- Error details with context
- Performance metrics
- Queue statistics

## Error Handling

### Retry Strategy
1. **Exponential Backoff**: Delays increase exponentially (1s, 2s, 4s, 8s...)
2. **Maximum Attempts**: Configurable retry limit (default: 3)
3. **Maximum Delay**: Capped at 5 minutes
4. **Graceful Degradation**: Continue with available data on partial failures

### Error Types
- **API Rate Limits**: Automatic retry with backoff
- **Network Timeouts**: Retry with exponential backoff
- **Data Processing Errors**: Log and continue with partial data
- **Database Errors**: Retry database operations
- **Validation Errors**: Mark job as failed (no retry)

## Performance Considerations

### Concurrency Control
- Maximum 3 concurrent jobs by default
- Prevents API rate limit violations
- Configurable based on system resources

### Memory Management
- Jobs are processed individually
- Large datasets are streamed when possible
- Automatic cleanup of completed jobs

### Database Optimization
- Compound indexes for efficient job querying
- TTL indexes for automatic cleanup
- Connection pooling for database operations

## Integration with Cache System

The background refresh system integrates seamlessly with the existing cache system:

1. **Cache Expiry Detection**: Automatically detects expired cache entries
2. **Smart Scheduling**: Schedules refresh based on cache age and popularity
3. **Cache Warming**: Preemptively refreshes popular profiles
4. **Stale-While-Revalidate**: Serves stale cache while refreshing in background

## Testing

### Unit Tests
- `BackgroundJobQueue.test.ts` - Job queue functionality
- `DataRefreshScheduler.test.ts` - Scheduler operations
- Mock external dependencies for isolated testing

### Integration Tests
- End-to-end job processing
- Database integration
- Error handling scenarios

### Load Testing
- Concurrent job processing
- Queue performance under load
- Memory usage monitoring

## Deployment Considerations

### Production Setup
1. **Database Indexes**: Ensure proper indexes are created
2. **Monitoring**: Set up alerts for failed jobs
3. **Resource Limits**: Configure appropriate memory/CPU limits
4. **Scaling**: Consider horizontal scaling for high-volume scenarios

### Health Checks
```typescript
// Health check endpoint
app.get('/health/background-jobs', async (req, res) => {
  const stats = await backgroundJobQueue.getQueueStats();
  const schedulerStatus = dataRefreshScheduler.getStatus();
  
  res.json({
    status: 'healthy',
    queue: stats,
    scheduler: schedulerStatus
  });
});
```

## Future Enhancements

1. **Distributed Processing**: Support for multiple worker nodes
2. **Advanced Scheduling**: ML-based scheduling optimization
3. **Real-time Updates**: WebSocket notifications for job progress
4. **Batch Processing**: Efficient batch updates for multiple profiles
5. **Metrics Dashboard**: Real-time monitoring dashboard

## Troubleshooting

### Common Issues

1. **Jobs Stuck in Processing**
   - Check for crashed worker processes
   - Verify database connectivity
   - Review timeout configurations

2. **High Memory Usage**
   - Monitor concurrent job limits
   - Check for memory leaks in data processing
   - Optimize data structures

3. **API Rate Limits**
   - Review retry backoff settings
   - Implement circuit breakers
   - Consider API key rotation

### Debug Commands

```bash
# Check job queue status
curl http://localhost:3000/health/background-jobs

# View recent job logs
tail -f logs/background-jobs.log

# Monitor database job collection
db.backgroundjobs.find({status: "processing"})
```

## API Reference

### BackgroundJobQueue Methods

- `scheduleDataRefresh(personId, personName, priority?, scheduledFor?)` - Schedule full refresh
- `scheduleIncrementalUpdate(personId, personName, fields, priority?, scheduledFor?)` - Schedule partial update
- `schedulePopularProfileUpdates()` - Schedule popular profile updates
- `getJobStatus(jobId)` - Get job status
- `getQueueStats()` - Get queue statistics
- `cleanupOldJobs(olderThanDays?)` - Clean up old jobs

### DataRefreshScheduler Methods

- `start()` - Start scheduler
- `stop()` - Stop scheduler
- `scheduleSmartRefresh(personId)` - Smart refresh based on profile age
- `scheduleImmediateRefresh(personId, personName, priority?)` - Immediate refresh
- `scheduleIncrementalUpdate(personId, personName, fields, priority?)` - Incremental update
- `triggerPopularProfileUpdates()` - Manual trigger for popular profiles
- `triggerExpiredCacheRefresh()` - Manual trigger for expired cache
- `getStatus()` - Get scheduler status
- `getDetailedStatus()` - Get detailed status with queue stats