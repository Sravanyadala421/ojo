import logger from '../utils/logger';
import { linkedInService } from './LinkedInService';
import { linkedInAuthService } from './LinkedInAuthService';
import { linkedInFallbackService } from './LinkedInFallbackService';
import { LinkedInProfessionalData, LinkedInCareerTimeline } from '../types/linkedin';

export interface LinkedInIntegrationConfig {
  enableFallback: boolean;
  cacheResults: boolean;
  maxRetries: number;
  retryDelay: number;
}

export class LinkedInIntegrationService {
  private config: LinkedInIntegrationConfig;
  private isInitialized = false;

  constructor(config?: Partial<LinkedInIntegrationConfig>) {
    this.config = {
      enableFallback: true,
      cacheResults: true,
      maxRetries: 3,
      retryDelay: 1000,
      ...config
    };
  }

  /**
   * Initialize the LinkedIn integration service
   */
  async initialize(): Promise<void> {
    try {
      logger.info('Initializing LinkedIn integration service');

      // Check if LinkedIn API is configured
      if (!linkedInAuthService.isConfigured()) {
        logger.warn('LinkedIn API not configured, fallback mechanisms will be used');
        this.isInitialized = true;
        return;
      }

      // Try to use stored access token if available
      const storedToken = linkedInAuthService.getStoredAccessToken();
      if (storedToken) {
        linkedInService.setAccessToken(storedToken);
        
        // Validate the token
        const isValid = await linkedInAuthService.validateToken(storedToken);
        if (isValid) {
          logger.info('LinkedIn API initialized with stored access token');
          this.isInitialized = true;
          return;
        } else {
          logger.warn('Stored LinkedIn access token is invalid');
        }
      }

      // Check API availability
      const isAvailable = await linkedInService.checkApiAvailability();
      if (isAvailable) {
        logger.info('LinkedIn API is available');
      } else {
        logger.warn('LinkedIn API is not available, fallback mechanisms will be used');
      }

      this.isInitialized = true;
      logger.info('LinkedIn integration service initialized');

    } catch (error) {
      logger.error('Error initializing LinkedIn integration service:', undefined, error);
      this.isInitialized = true; // Continue with fallback mechanisms
    }
  }

  /**
   * Get professional data for a person with automatic fallback
   */
  async getProfessionalData(personName: string): Promise<LinkedInProfessionalData | null> {
    if (!this.isInitialized) {
      await this.initialize();
    }

    logger.info(`Getting LinkedIn professional data for: ${personName}`);

    // Try LinkedIn API first
    const linkedInData = await this.tryLinkedInAPI(personName);
    if (linkedInData) {
      logger.info(`Successfully retrieved LinkedIn data for: ${personName}`);
      return linkedInData;
    }

    // Use fallback mechanisms if enabled
    if (this.config.enableFallback) {
      logger.info(`LinkedIn API failed, trying fallback mechanisms for: ${personName}`);
      const fallbackData = await linkedInFallbackService.getProfessionalDataWithFallback(personName);
      
      if (fallbackData) {
        logger.info(`Successfully retrieved fallback data for: ${personName}`);
        return fallbackData;
      }
    }

    // Return minimal data structure if everything fails
    logger.warn(`No professional data available for: ${personName}, returning minimal structure`);
    return linkedInFallbackService.createMinimalProfessionalData(personName);
  }

  /**
   * Create career timeline with fallback support
   */
  async getCareerTimeline(personName: string): Promise<LinkedInCareerTimeline | null> {
    const professionalData = await this.getProfessionalData(personName);
    
    if (!professionalData) {
      return null;
    }

    try {
      const timeline = linkedInService.createCareerTimeline(professionalData);
      logger.info(`Created career timeline for: ${personName}`);
      return timeline;
    } catch (error) {
      logger.error(`Error creating career timeline for ${personName}:`, undefined, error);
      return null;
    }
  }

  /**
   * Try to get data from LinkedIn API with retries
   */
  private async tryLinkedInAPI(personName: string): Promise<LinkedInProfessionalData | null> {
    let lastError: Error | null = null;

    for (let attempt = 1; attempt <= this.config.maxRetries; attempt++) {
      try {
        logger.debug(`LinkedIn API attempt ${attempt}/${this.config.maxRetries} for: ${personName}`);
        
        const data = await linkedInService.getProfessionalDataByName(personName);
        if (data) {
          return data;
        }
        
        // If no data found, don't retry
        break;
        
      } catch (error) {
        lastError = error as Error;
        logger.warn(`LinkedIn API attempt ${attempt} failed:`, error);
        
        if (attempt < this.config.maxRetries) {
          await this.delay(this.config.retryDelay * attempt);
        }
      }
    }

    if (lastError) {
      logger.error(`LinkedIn API failed after ${this.config.maxRetries} attempts:`, undefined, lastError);
    }

    return null;
  }

  /**
   * Delay execution for specified milliseconds
   */
  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Check service health and availability
   */
  async getServiceHealth(): Promise<{
    linkedInAPI: boolean;
    fallbackSources: string[];
    isConfigured: boolean;
    isInitialized: boolean;
  }> {
    const linkedInAPI = await linkedInService.checkApiAvailability();
    const fallbackSources = await linkedInFallbackService.getAvailableFallbackSources();
    const isConfigured = linkedInAuthService.isConfigured();

    return {
      linkedInAPI,
      fallbackSources,
      isConfigured,
      isInitialized: this.isInitialized
    };
  }

  /**
   * Set LinkedIn access token
   */
  setAccessToken(token: string): void {
    linkedInService.setAccessToken(token);
    logger.info('LinkedIn access token updated');
  }

  /**
   * Generate LinkedIn OAuth URL for authentication
   */
  generateAuthUrl(state?: string): string {
    return linkedInAuthService.generateAuthUrl(state);
  }

  /**
   * Exchange authorization code for access token
   */
  async exchangeCodeForToken(code: string): Promise<boolean> {
    try {
      const token = await linkedInAuthService.exchangeCodeForToken(code);
      if (token) {
        this.setAccessToken(token.access_token);
        return true;
      }
      return false;
    } catch (error) {
      logger.error('Error exchanging LinkedIn authorization code:', undefined, error);
      return false;
    }
  }

  /**
   * Update configuration
   */
  updateConfig(newConfig: Partial<LinkedInIntegrationConfig>): void {
    this.config = { ...this.config, ...newConfig };
    logger.info('LinkedIn integration configuration updated');
  }

  /**
   * Get current configuration
   */
  getConfig(): LinkedInIntegrationConfig {
    return { ...this.config };
  }
}

// Export singleton instance
export const linkedInIntegrationService = new LinkedInIntegrationService();