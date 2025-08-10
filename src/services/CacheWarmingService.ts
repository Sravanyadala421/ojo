/**
 * Cache Warming Service
 * Handles proactive cache warming for popular profiles and search results
 */

import { cacheManager } from './CacheManager';
import { PersonProfile } from '../models/PersonProfile';
import { SearchHistory } from '../models/SearchHistory';
import { Cache } from '../models/Cache';
import { CacheKeys, CACHE_TTL } from '../utils/cacheKeys';
import config from '../config';

export interface WarmingJob {
  key: string;
  priority: 'high' | 'medium' | 'low';
  type: 'person' | 'search' | 'api';
  identifier: string;
  scheduledAt: Date;
  estimatedDuration?: number;
}

export interface WarmingStats {
  totalJobs: number;
  completedJobs: number;
  failedJobs: number;
  avgDuration: number;
  lastRun: Date;
}

export class CacheWarmingService {
  private isWarming = false;
  private warmingQueue: WarmingJob[] = [];
  private stats: WarmingStats = {
    totalJobs: 0,
    completedJobs: 0,
    failedJobs: 0,
    avgDuration: 0,
    lastRun: new Date()
  };

  /**
   * Start the cache warming process
   */
  async startWarming(): Promise<void> {
    if (this.isWarming) {
      console.log('Cache warming already in progress');
      return;
    }

    this.isWarming = true;
    console.log('Starting cache warming process...');

    try {
      // Warm popular profiles
      await this.warmPopularProfiles();
      
      // Warm trending searches
      await this.warmTrendingSearches();
      
      // Warm expired high-priority cache entries
      await this.warmExpiredEntries();
      
      // Process warming queue
      await this.processWarmingQueue();
      
      this.stats.lastRun = new Date();
      console.log('Cache warming completed successfully');
    } catch (error) {
      console.error('Cache warming failed:', error);
    } finally {
      this.isWarming = false;
    }
  }

  /**
   * Schedule a cache warming job
   */
  scheduleWarming(job: Omit<WarmingJob, 'scheduledAt'>): void {
    const warmingJob: WarmingJob = {
      ...job,
      scheduledAt: new Date()
    };

    // Add to queue with priority ordering
    this.warmingQueue.push(warmingJob);
    this.warmingQueue.sort((a, b) => {
      const priorityOrder = { high: 3, medium: 2, low: 1 };
      return priorityOrder[b.priority] - priorityOrder[a.priority];
    });

    console.log(`Scheduled cache warming job: ${job.key} (${job.priority} priority)`);
  }

  /**
   * Warm popular profiles based on view count and recent activity
   */
  private async warmPopularProfiles(): Promise<void> {
    try {
      console.log('Warming popular profiles...');
      
      // Get top 50 most popular profiles
      const popularProfiles = await PersonProfile.find({
        isActive: true,
        isPublic: true
      })
      .sort({ popularityScore: -1, viewCount: -1 })
      .limit(50)
      .select('personId slug biographical.fullName viewCount popularityScore');

      for (const profile of popularProfiles) {
        const jobs: WarmingJob[] = [
          {
            key: CacheKeys.personById(profile.personId),
            priority: this.determinePriority(profile.viewCount, profile.popularityScore),
            type: 'person',
            identifier: profile.personId,
            scheduledAt: new Date(),
            estimatedDuration: 2000 // 2 seconds estimated
          },
          {
            key: CacheKeys.personBySlug(profile.slug),
            priority: this.determinePriority(profile.viewCount, profile.popularityScore),
            type: 'person',
            identifier: profile.slug,
            scheduledAt: new Date(),
            estimatedDuration: 2000
          }
        ];

        jobs.forEach(job => this.scheduleWarming(job));
      }

      console.log(`Scheduled warming for ${popularProfiles.length} popular profiles`);
    } catch (error) {
      console.error('Error warming popular profiles:', error);
    }
  }

  /**
   * Warm trending search results
   */
  private async warmTrendingSearches(): Promise<void> {
    try {
      console.log('Warming trending searches...');
      
      // Get trending searches from the last 7 days
      const trendingSearches = await SearchHistory.getPopularSearches(7, 20);

      for (const search of trendingSearches) {
        const job: WarmingJob = {
          key: CacheKeys.search(search._id),
          priority: search.count > 50 ? 'high' : search.count > 20 ? 'medium' : 'low',
          type: 'search',
          identifier: search._id,
          scheduledAt: new Date(),
          estimatedDuration: 3000 // 3 seconds estimated
        };

        this.scheduleWarming(job);
      }

      console.log(`Scheduled warming for ${trendingSearches.length} trending searches`);
    } catch (error) {
      console.error('Error warming trending searches:', error);
    }
  }

  /**
   * Warm expired high-priority cache entries
   */
  private async warmExpiredEntries(): Promise<void> {
    try {
      console.log('Warming expired high-priority entries...');
      
      // Find expired entries with high priority
      const expiredEntries = await Cache.find({
        'metadata.expiresAt': { $lt: new Date() },
        priority: { $in: ['high', 'critical'] },
        isActive: true
      })
      .limit(30)
      .sort({ priority: -1, accessCount: -1 });

      for (const entry of expiredEntries) {
        const job: WarmingJob = {
          key: entry.key,
          priority: entry.priority as 'high' | 'medium' | 'low',
          type: entry.keyType as 'person' | 'search' | 'api',
          identifier: entry.key,
          scheduledAt: new Date(),
          estimatedDuration: 2500
        };

        this.scheduleWarming(job);
      }

      console.log(`Scheduled warming for ${expiredEntries.length} expired high-priority entries`);
    } catch (error) {
      console.error('Error warming expired entries:', error);
    }
  }

  /**
   * Process the warming queue
   */
  private async processWarmingQueue(): Promise<void> {
    console.log(`Processing ${this.warmingQueue.length} warming jobs...`);
    
    const batchSize = 5; // Process 5 jobs concurrently
    const batches = this.chunkArray(this.warmingQueue, batchSize);

    for (const batch of batches) {
      const promises = batch.map(job => this.processWarmingJob(job));
      await Promise.allSettled(promises);
      
      // Small delay between batches to avoid overwhelming the system
      await this.delay(100);
    }

    // Clear the queue
    this.warmingQueue = [];
  }

  /**
   * Process a single warming job
   */
  private async processWarmingJob(job: WarmingJob): Promise<void> {
    const startTime = Date.now();
    this.stats.totalJobs++;

    try {
      console.log(`Processing warming job: ${job.key}`);
      
      // Check if already cached and not expired
      const exists = await cacheManager.exists(job.key);
      if (exists) {
        console.log(`Skipping ${job.key} - already cached`);
        this.stats.completedJobs++;
        return;
      }

      // Warm based on job type
      switch (job.type) {
        case 'person':
          await this.warmPersonProfile(job);
          break;
        case 'search':
          await this.warmSearchResults(job);
          break;
        case 'api':
          await this.warmApiResponse(job);
          break;
        default:
          console.warn(`Unknown warming job type: ${job.type}`);
      }

      const duration = Date.now() - startTime;
      this.updateStats(duration, true);
      
      console.log(`Completed warming job: ${job.key} (${duration}ms)`);
    } catch (error) {
      console.error(`Failed warming job: ${job.key}`, error);
      this.stats.failedJobs++;
      this.updateStats(Date.now() - startTime, false);
    }
  }

  /**
   * Warm a person profile
   */
  private async warmPersonProfile(job: WarmingJob): Promise<void> {
    try {
      let profile;
      
      if (job.identifier.includes('-')) {
        // Likely a slug
        profile = await PersonProfile.findBySlug(job.identifier);
      } else {
        // Likely a personId
        profile = await PersonProfile.findOne({ 
          personId: job.identifier, 
          isActive: true, 
          isPublic: true 
        });
      }

      if (profile) {
        await cacheManager.set(job.key, profile.toObject(), {
          ttl: CACHE_TTL.PERSON_PROFILE,
          priority: job.priority,
          tags: ['person', profile.biographical.occupation || 'unknown'].filter(Boolean)
        });
      }
    } catch (error) {
      console.error(`Error warming person profile ${job.identifier}:`, error);
      throw error;
    }
  }

  /**
   * Warm search results
   */
  private async warmSearchResults(job: WarmingJob): Promise<void> {
    try {
      // This would typically involve running the actual search
      // For now, we'll simulate by finding related profiles
      const searchResults = await PersonProfile.searchByName(job.identifier, 10);
      
      if (searchResults.length > 0) {
        await cacheManager.set(job.key, searchResults, {
          ttl: CACHE_TTL.SEARCH_RESULTS,
          priority: job.priority,
          tags: ['search', 'results']
        });
      }
    } catch (error) {
      console.error(`Error warming search results ${job.identifier}:`, error);
      throw error;
    }
  }

  /**
   * Warm API response
   */
  private async warmApiResponse(job: WarmingJob): Promise<void> {
    try {
      // This would involve making the actual API call
      // Implementation depends on the specific API
      console.log(`API warming not implemented for: ${job.identifier}`);
    } catch (error) {
      console.error(`Error warming API response ${job.identifier}:`, error);
      throw error;
    }
  }

  /**
   * Determine cache priority based on metrics
   */
  private determinePriority(viewCount: number, popularityScore: number): 'high' | 'medium' | 'low' {
    const score = viewCount * 0.3 + popularityScore * 0.7;
    
    if (score > 1000) return 'high';
    if (score > 100) return 'medium';
    return 'low';
  }

  /**
   * Update warming statistics
   */
  private updateStats(duration: number, success: boolean): void {
    if (success) {
      this.stats.completedJobs++;
    }
    
    // Update average duration
    const totalDuration = this.stats.avgDuration * (this.stats.completedJobs - 1) + duration;
    this.stats.avgDuration = totalDuration / this.stats.completedJobs;
  }

  /**
   * Get warming statistics
   */
  getStats(): WarmingStats {
    return { ...this.stats };
  }

  /**
   * Check if warming is currently in progress
   */
  isWarmingInProgress(): boolean {
    return this.isWarming;
  }

  /**
   * Get current queue size
   */
  getQueueSize(): number {
    return this.warmingQueue.length;
  }

  /**
   * Clear the warming queue
   */
  clearQueue(): void {
    this.warmingQueue = [];
  }

  /**
   * Utility: Chunk array into smaller arrays
   */
  private chunkArray<T>(array: T[], size: number): T[][] {
    const chunks: T[][] = [];
    for (let i = 0; i < array.length; i += size) {
      chunks.push(array.slice(i, i + size));
    }
    return chunks;
  }

  /**
   * Utility: Delay execution
   */
  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

// Singleton instance
export const cacheWarmingService = new CacheWarmingService();

// Schedule periodic cache warming (every 4 hours)
if (config.server.nodeEnv === 'production') {
  setInterval(() => {
    cacheWarmingService.startWarming().catch(error => {
      console.error('Scheduled cache warming failed:', error);
    });
  }, 4 * 60 * 60 * 1000); // 4 hours
}