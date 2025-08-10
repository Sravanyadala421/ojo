import logger from '../utils/logger';
import { LinkedInProfessionalData, LinkedInProfile, LinkedInPosition, LinkedInEducation } from '../types/linkedin';

export interface FallbackDataSource {
  name: string;
  priority: number;
  isAvailable(): Promise<boolean>;
  fetchProfessionalData(personName: string): Promise<Partial<LinkedInProfessionalData> | null>;
}

export class LinkedInFallbackService {
  private fallbackSources: FallbackDataSource[] = [];

  constructor() {
    // Register default fallback sources
    this.registerFallbackSource(new WebScrapingFallback());
    this.registerFallbackSource(new CachedDataFallback());
    this.registerFallbackSource(new PublicProfileFallback());
  }

  /**
   * Register a new fallback data source
   */
  registerFallbackSource(source: FallbackDataSource): void {
    this.fallbackSources.push(source);
    // Sort by priority (higher priority first)
    this.fallbackSources.sort((a, b) => b.priority - a.priority);
    logger.info(`Registered LinkedIn fallback source: ${source.name}`);
  }

  /**
   * Attempt to get professional data using fallback mechanisms
   */
  async getProfessionalDataWithFallback(personName: string): Promise<LinkedInProfessionalData | null> {
    logger.info(`Attempting to get LinkedIn data for ${personName} using fallback mechanisms`);

    for (const source of this.fallbackSources) {
      try {
        const isAvailable = await source.isAvailable();
        if (!isAvailable) {
          logger.debug(`Fallback source ${source.name} is not available`);
          continue;
        }

        logger.info(`Trying fallback source: ${source.name}`);
        const data = await source.fetchProfessionalData(personName);
        
        if (data && this.isValidProfessionalData(data)) {
          logger.info(`Successfully retrieved data from fallback source: ${source.name}`);
          return this.normalizeProfessionalData(data);
        }
      } catch (error) {
        logger.error(`Error with fallback source ${source.name}:`, undefined, error);
        continue;
      }
    }

    logger.warn(`No fallback sources could provide LinkedIn data for: ${personName}`);
    return null;
  }

  /**
   * Create a minimal professional data structure when no data is available
   */
  createMinimalProfessionalData(personName: string): LinkedInProfessionalData {
    const [firstName, ...lastNameParts] = personName.split(' ');
    const lastName = lastNameParts.join(' ');

    return {
      profile: {
        id: `fallback-${Date.now()}`,
        firstName: firstName || '',
        lastName: lastName || '',
        headline: 'Professional',
        summary: `Professional profile for ${personName}. Limited information available.`
      },
      positions: [],
      education: [],
      skills: [],
      certifications: [],
      publications: []
    };
  }

  /**
   * Validate if professional data has minimum required fields
   */
  private isValidProfessionalData(data: Partial<LinkedInProfessionalData>): boolean {
    return !!(data.profile && (data.profile.firstName || data.profile.lastName));
  }

  /**
   * Normalize partial professional data to full structure
   */
  private normalizeProfessionalData(data: Partial<LinkedInProfessionalData>): LinkedInProfessionalData {
    return {
      profile: data.profile || {
        id: `fallback-${Date.now()}`,
        firstName: '',
        lastName: ''
      },
      positions: data.positions || [],
      education: data.education || [],
      skills: data.skills || [],
      certifications: data.certifications || [],
      publications: data.publications || []
    };
  }

  /**
   * Get available fallback sources
   */
  async getAvailableFallbackSources(): Promise<string[]> {
    const availableSources: string[] = [];
    
    for (const source of this.fallbackSources) {
      try {
        const isAvailable = await source.isAvailable();
        if (isAvailable) {
          availableSources.push(source.name);
        }
      } catch (error) {
        logger.error(`Error checking availability of ${source.name}:`, undefined, error);
      }
    }

    return availableSources;
  }
}

/**
 * Web scraping fallback for public LinkedIn profiles
 */
class WebScrapingFallback implements FallbackDataSource {
  name = 'Web Scraping';
  priority = 3;

  async isAvailable(): Promise<boolean> {
    // Check if web scraping is enabled and configured
    return process.env.ENABLE_WEB_SCRAPING === 'true';
  }

  async fetchProfessionalData(personName: string): Promise<Partial<LinkedInProfessionalData> | null> {
    try {
      logger.info(`Attempting web scraping for: ${personName}`);
      
      // This is a placeholder for actual web scraping implementation
      // In a real implementation, you would:
      // 1. Search for the person's public LinkedIn profile
      // 2. Scrape publicly available information
      // 3. Parse and structure the data
      
      // For now, return null to indicate no data available
      logger.warn('Web scraping fallback not implemented');
      return null;
      
    } catch (error) {
      logger.error('Web scraping fallback error:', undefined, error);
      return null;
    }
  }
}

/**
 * Cached data fallback for previously fetched LinkedIn data
 */
class CachedDataFallback implements FallbackDataSource {
  name = 'Cached Data';
  priority = 5;

  async isAvailable(): Promise<boolean> {
    // Always available as it uses local cache
    return true;
  }

  async fetchProfessionalData(personName: string): Promise<Partial<LinkedInProfessionalData> | null> {
    try {
      logger.info(`Checking cached LinkedIn data for: ${personName}`);
      
      // This would integrate with your caching system
      // For now, return null to indicate no cached data
      logger.debug('No cached LinkedIn data found');
      return null;
      
    } catch (error) {
      logger.error('Cached data fallback error:', undefined, error);
      return null;
    }
  }
}

/**
 * Public profile fallback using publicly available information
 */
class PublicProfileFallback implements FallbackDataSource {
  name = 'Public Profile';
  priority = 2;

  async isAvailable(): Promise<boolean> {
    return true;
  }

  async fetchProfessionalData(personName: string): Promise<Partial<LinkedInProfessionalData> | null> {
    try {
      logger.info(`Attempting public profile lookup for: ${personName}`);
      
      // This could integrate with other professional databases or APIs
      // For now, create a minimal profile structure
      const [firstName, ...lastNameParts] = personName.split(' ');
      const lastName = lastNameParts.join(' ');

      if (!firstName) {
        return null;
      }

      const profile: LinkedInProfile = {
        id: `public-${Date.now()}`,
        firstName,
        lastName,
        headline: 'Professional',
        summary: `Public profile information for ${personName}. Limited data available from public sources.`
      };

      return {
        profile,
        positions: [],
        education: [],
        skills: [],
        certifications: [],
        publications: []
      };
      
    } catch (error) {
      logger.error('Public profile fallback error:', undefined, error);
      return null;
    }
  }
}

// Export singleton instance
export const linkedInFallbackService = new LinkedInFallbackService();