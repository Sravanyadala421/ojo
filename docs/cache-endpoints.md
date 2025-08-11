# Cache Management and Performance Endpoints

This document describes the cache management and performance monitoring endpoints implemented for the KnowIt application.

## Overview

The cache endpoints provide comprehensive functionality for:
- Cache statistics and monitoring
- Cache warming and performance optimization
- Cache invalidation and refresh operations
- System health and status monitoring
- Performance metrics and analytics

## Base URL

All cache endpoints are available under:
```
/api/cache
```

## Endpoints

### 1. Cache Statistics

#### GET /api/cache/stats
Get comprehensive cache statistics including hit rates, memory usage, and performance metrics.

**Response:**
```json
{
  "success": true,
  "data": {
    "current": {
      "hits": 1000,
      "misses": 200,
      "hitRate": 83.33,
      "totalKeys": 500,
      "memoryUsage": 1024000,
      "avgResponseTime": 15
    },
    "warming": {
      "totalJobs": 50,
      "completedJobs": 45,
      "failedJobs": 2,
      "avgDuration": 2500,
      "lastRun": "2024-01-15T10:30:00.000Z"
    },
    "monitoring": {
      "period": "daily",
      "performance": { ... },
      "memoryUsage": { ... }
    },
    "trends": {
      "performance": [...],
      "memory": [...]
    },
    "timestamp": "2024-01-15T10:30:00.000Z"
  }
}
```

### 2. Cache Health

#### GET /api/cache/health
Check the health status of the cache system including Redis and MongoDB connections.

**Response:**
```json
{
  "success": true,
  "data": {
    "redis": {
      "status": "healthy",
      "details": { ... }
    },
    "mongodb": {
      "status": "healthy", 
      "details": { ... }
    },
    "overall": "healthy",
    "recentAlerts": [...],
    "timestamp": "2024-01-15T10:30:00.000Z"
  }
}
```

**Status Codes:**
- `200`: Healthy
- `206`: Degraded
- `503`: Critical

### 3. Cache Warming

#### POST /api/cache/warm
Start cache warming for specific profiles and searches.

**Request Body:**
```json
{
  "profiles": ["profile1", "profile2"],
  "searches": ["search1", "search2"],
  "priority": "medium"
}
```

**Response:**
```json
{
  "success": true,
  "message": "Cache warming started",
  "data": {
    "queueSize": 10,
    "priority": "medium",
    "scheduledProfiles": 2,
    "scheduledSearches": 2,
    "timestamp": "2024-01-15T10:30:00.000Z"
  }
}
```

#### POST /api/cache/warm/popular
Warm cache for popular profiles and trending searches.

**Request Body:**
```json
{
  "limit": 50,
  "priority": "medium"
}
```

**Response:**
```json
{
  "success": true,
  "message": "Popular cache warming started",
  "data": {
    "queueSize": 100,
    "profilesScheduled": 70,
    "searchesScheduled": 30,
    "priority": "medium",
    "timestamp": "2024-01-15T10:30:00.000Z"
  }
}
```

#### GET /api/cache/warm/status
Get cache warming status and queue information.

**Response:**
```json
{
  "success": true,
  "data": {
    "isInProgress": false,
    "queueSize": 0,
    "stats": {
      "totalJobs": 100,
      "completedJobs": 95,
      "failedJobs": 3,
      "avgDuration": 2000,
      "lastRun": "2024-01-15T10:00:00.000Z"
    },
    "timestamp": "2024-01-15T10:30:00.000Z"
  }
}
```

### 4. Cache Invalidation

#### DELETE /api/cache/invalidate
Invalidate cache entries by pattern, tags, or specific keys.

**Request Body:**
```json
{
  "pattern": "person:*",
  "tags": ["user", "profile"],
  "keys": ["key1", "key2", "key3"]
}
```

**Response:**
```json
{
  "success": true,
  "message": "Cache invalidation completed",
  "data": {
    "totalDeleted": 42,
    "operations": [
      "pattern: person:* (25 keys)",
      "tags: user, profile (15 keys)",
      "keys: 3 specified (2 deleted)"
    ],
    "timestamp": "2024-01-15T10:30:00.000Z"
  }
}
```

### 5. Cache Refresh

#### POST /api/cache/refresh
Refresh specific cache entries by deleting them to force reload on next access.

**Request Body:**
```json
{
  "keys": ["key1", "key2"],
  "profileIds": ["profile1", "profile2"],
  "searchQueries": ["query1", "query2"]
}
```

**Response:**
```json
{
  "success": true,
  "message": "Cache refresh completed",
  "data": {
    "refreshedCount": 6,
    "failedCount": 0,
    "refreshedKeys": ["person:profile1", "person:profile2", ...],
    "failedKeys": [],
    "timestamp": "2024-01-15T10:30:00.000Z"
  }
}
```

### 6. Cache Cleanup

#### POST /api/cache/cleanup
Clean up expired and low-priority cache entries.

**Request Body:**
```json
{
  "force": false
}
```

**Response:**
```json
{
  "success": true,
  "message": "Cache cleanup completed",
  "data": {
    "cacheEntriesDeleted": 50,
    "monitoringEntriesDeleted": 0,
    "force": false,
    "timestamp": "2024-01-15T10:30:00.000Z"
  }
}
```

### 7. Cache Monitoring

#### GET /api/cache/monitoring
Get detailed cache monitoring data for analysis.

**Query Parameters:**
- `period`: `hourly`, `daily`, `weekly`, `monthly` (default: `daily`)
- `days`: Number of days to retrieve (default: `7`)
- `includeAlerts`: Include health alerts (default: `true`)
- `includeTopKeys`: Include top performing keys (default: `true`)

**Response:**
```json
{
  "success": true,
  "data": {
    "period": "daily",
    "days": 7,
    "entries": [...],
    "alerts": [...],
    "topKeys": [...],
    "timestamp": "2024-01-15T10:30:00.000Z"
  }
}
```

### 8. Cache Keys

#### GET /api/cache/keys/:pattern
Get cache keys matching a specific pattern.

**Parameters:**
- `pattern`: Key pattern (e.g., `person:test`)

**Query Parameters:**
- `limit`: Maximum number of keys to return (default: `100`)

**Allowed Patterns:**
- `person:*`
- `search:*`
- `api:*`
- `stats:*`
- `image:*`

**Response:**
```json
{
  "success": true,
  "data": {
    "pattern": "person:test",
    "keys": [...],
    "count": 25,
    "limit": 100,
    "timestamp": "2024-01-15T10:30:00.000Z"
  }
}
```

### 9. System Status

#### GET /api/cache/system/status
Get comprehensive system status including cache, database, and performance metrics.

**Response:**
```json
{
  "success": true,
  "data": {
    "health": {
      "status": "healthy",
      "uptime": 3600000,
      "timestamp": "2024-01-15T10:30:00.000Z",
      "version": "1.0.0",
      "environment": "production"
    },
    "services": [
      {
        "name": "MongoDB",
        "status": "healthy",
        "responseTime": 10,
        "details": { ... },
        "lastChecked": "2024-01-15T10:30:00.000Z"
      },
      {
        "name": "Redis",
        "status": "healthy",
        "responseTime": 5,
        "details": { ... },
        "lastChecked": "2024-01-15T10:30:00.000Z"
      }
    ],
    "database": {
      "collections": {
        "users": 1000,
        "profiles": 5000,
        "searchHistory": 10000,
        "cacheEntries": 2000,
        "monitoringEntries": 500
      },
      "totalDocuments": 18500,
      "indexStats": [...]
    },
    "performance": {
      "memory": {
        "used": 1024000000,
        "total": 8192000000,
        "percentage": 12.5,
        "heap": {
          "used": 512000000,
          "total": 1024000000
        }
      },
      "cpu": {
        "usage": 15.5,
        "loadAverage": [0.5, 0.3, 0.2]
      },
      "cache": {
        "hitRate": 85.2,
        "totalKeys": 1500,
        "memoryUsage": 256000000
      },
      "requests": {
        "total": 50000,
        "avgResponseTime": 125.5,
        "errorRate": 0.5
      }
    },
    "features": {
      "cacheWarming": {
        "enabled": true,
        "inProgress": false,
        "queueSize": 0,
        "lastRun": "2024-01-15T10:00:00.000Z"
      },
      "backgroundJobs": {
        "enabled": true,
        "activeJobs": 0
      }
    }
  }
}
```

**Status Codes:**
- `200`: Healthy
- `206`: Degraded
- `503`: Critical

## Error Responses

All endpoints return consistent error responses:

```json
{
  "success": false,
  "error": "Error message",
  "details": "Detailed error information"
}
```

Common HTTP status codes:
- `400`: Bad Request (invalid parameters)
- `403`: Forbidden (pattern not allowed)
- `409`: Conflict (operation already in progress)
- `500`: Internal Server Error

## Usage Examples

### Basic Cache Statistics
```bash
curl -X GET "http://localhost:3000/api/cache/stats"
```

### Start Cache Warming
```bash
curl -X POST "http://localhost:3000/api/cache/warm" \
  -H "Content-Type: application/json" \
  -d '{
    "profiles": ["elon-musk", "bill-gates"],
    "priority": "high"
  }'
```

### Invalidate Cache by Pattern
```bash
curl -X DELETE "http://localhost:3000/api/cache/invalidate" \
  -H "Content-Type: application/json" \
  -d '{
    "pattern": "person:test-*"
  }'
```

### Get System Status
```bash
curl -X GET "http://localhost:3000/api/cache/system/status"
```

## Performance Considerations

1. **Rate Limiting**: Cache warming operations are rate-limited to prevent system overload
2. **Batch Processing**: Multiple operations are processed in batches for efficiency
3. **Background Processing**: Long-running operations are handled asynchronously
4. **Memory Management**: Automatic cleanup of expired entries prevents memory leaks
5. **Monitoring**: Comprehensive monitoring helps identify performance bottlenecks

## Security

1. **Pattern Restrictions**: Only specific patterns are allowed for key searches
2. **Input Validation**: All inputs are validated to prevent injection attacks
3. **Rate Limiting**: Endpoints are protected against abuse
4. **Error Handling**: Sensitive information is not exposed in error messages

## Monitoring and Alerting

The cache system provides built-in monitoring and alerting:

1. **Performance Metrics**: Hit rates, response times, memory usage
2. **Health Checks**: Service availability and response times
3. **Alerts**: Automatic alerts for critical issues
4. **Trends**: Historical data for capacity planning
5. **Top Keys**: Identification of most accessed cache entries

## Best Practices

1. **Regular Monitoring**: Check cache statistics regularly
2. **Proactive Warming**: Warm cache for popular content during low-traffic periods
3. **Cleanup Scheduling**: Run cleanup operations regularly to maintain performance
4. **Alert Configuration**: Set up alerts for critical metrics
5. **Capacity Planning**: Monitor trends to plan for scaling needs