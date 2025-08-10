import axios, { AxiosInstance } from 'axios';
import logger from '../utils/logger';
import {
  LinkedInProfile,
  LinkedInPosition,
  LinkedInEducation,
  LinkedInProfessionalData,
  LinkedInSearchResult,
  LinkedInApiError,
  LinkedInCareerTimeline,
  LinkedInTimelineEvent,
  LinkedInCareerGap
} from '../types/linkedin';

export class LinkedInService {
  private client: AxiosInstance;
  private readonly baseUrl = 'https://api.linkedin.com/v2';
  private readonly requestDelay = 200; // 200ms between requests to respect rate limits
  private lastRequestTime = 0;
  private accessToken: string | null = null;

  constructor() {
    this.client = axios.create({
      baseURL: this.baseUrl,
      timeout: 15000,
      headers: {
        'Accept': 'application/json',
        'Content-Type': 'application/json'
      }
    });

    // Add request interceptor for authentication
    this.client.interceptors.request.use(
      (config) => {
        if (this.accessToken) {
          config.headers.Authorization = `Bearer ${this.accessToken}`;
        }
        return config;
      },
      (error) => {
        logger.error('LinkedIn API request error:', undefined, error);
        return Promise.reject(error);
      }
    );

    // Add response interceptor for error handling
    this.client.interceptors.response.use(
      (response) => response,
      (error) => {
        logger.error('LinkedIn API error:', undefined, {
          url: error.config?.url,
          status: error.response?.status,
          message: error.message,
          data: error.response?.data
        });
        throw error;
      }
    );
  }

  /**
   * Set the access token for LinkedIn API authentication
   */
  setAccessToken(token: string): void {
    this.accessToken = token;
    logger.info('LinkedIn access token set');
  }

  /**
   * Implements rate limiting by ensuring minimum delay between requests
   */
  private async enforceRateLimit(): Promise<void> {
    const now = Date.now();
    const timeSinceLastRequest = now - this.lastRequestTime;
    
    if (timeSinceLastRequest < this.requestDelay) {
      const delay = this.requestDelay - timeSinceLastRequest;
      await new Promise(resolve => setTimeout(resolve, delay));
    }
    
    this.lastRequestTime = Date.now();
  }

  /**
   * Check if response contains an error
   */
  private isErrorResponse(data: any): data is LinkedInApiError {
    return data && data.error;
  }

  /**
   * Search for LinkedIn profiles by name
   */
  async searchProfiles(query: string, limit: number = 10): Promise<LinkedInSearchResult[]> {
    try {
      if (!this.accessToken) {
        logger.warn('LinkedIn API access token not set, returning empty results');
        return [];
      }

      await this.enforceRateLimit();
      
      const params = {
        q: 'people',
        keywords: query,
        count: Math.min(limit, 25), // LinkedIn API limit
        start: 0
      };

      logger.info(`Searching LinkedIn for: ${query}`);
      
      const response = await this.client.get('/peopleSearch', { params });
      
      if (this.isErrorResponse(response.data)) {
        throw new Error(`LinkedIn API error: ${response.data.error.message}`);
      }

      const results = this.parseSearchResults(response.data);
      logger.info(`Found ${results.length} LinkedIn search results for: ${query}`);
      
      return results;
    } catch (error) {
      logger.error('Error searching LinkedIn:', undefined, error);
      // Return empty array instead of throwing to allow fallback mechanisms
      return [];
    }
  }

  /**
   * Get detailed profile information by LinkedIn profile ID
   */
  async getProfileById(profileId: string): Promise<LinkedInProfessionalData | null> {
    try {
      if (!this.accessToken) {
        logger.warn('LinkedIn API access token not set, cannot fetch profile');
        return null;
      }

      await this.enforceRateLimit();
      
      logger.info(`Fetching LinkedIn profile for ID: ${profileId}`);
      
      // Fetch basic profile information
      const profileResponse = await this.client.get(`/people/${profileId}`, {
        params: {
          projection: '(id,firstName,lastName,headline,summary,location,industry,profilePicture,publicProfileUrl)'
        }
      });

      if (this.isErrorResponse(profileResponse.data)) {
        throw new Error(`LinkedIn API error: ${profileResponse.data.error.message}`);
      }

      const profile = this.parseProfile(profileResponse.data);

      // Fetch positions
      const positions = await this.getProfilePositions(profileId);
      
      // Fetch education
      const education = await this.getProfileEducation(profileId);
      
      // Fetch skills
      const skills = await this.getProfileSkills(profileId);
      
      // Fetch certifications
      const certifications = await this.getProfileCertifications(profileId);
      
      // Fetch publications
      const publications = await this.getProfilePublications(profileId);

      const professionalData: LinkedInProfessionalData = {
        profile,
        positions,
        education,
        skills,
        certifications,
        publications
      };

      logger.info(`Successfully fetched LinkedIn professional data for: ${profile.firstName} ${profile.lastName}`);
      return professionalData;
      
    } catch (error) {
      logger.error(`Error fetching LinkedIn profile ${profileId}:`, undefined, error);
      return null;
    }
  }

  /**
   * Get profile positions/work experience
   */
  private async getProfilePositions(profileId: string): Promise<LinkedInPosition[]> {
    try {
      await this.enforceRateLimit();
      
      const response = await this.client.get(`/people/${profileId}/positions`, {
        params: {
          projection: '(elements*(id,title,companyName,companyId,location,description,startDate,endDate,isCurrent))'
        }
      });

      if (this.isErrorResponse(response.data)) {
        logger.warn(`Error fetching positions for ${profileId}: ${response.data.error.message}`);
        return [];
      }

      return this.parsePositions(response.data.elements || []);
    } catch (error) {
      logger.error(`Error fetching positions for ${profileId}:`, undefined, error);
      return [];
    }
  }

  /**
   * Get profile education history
   */
  private async getProfileEducation(profileId: string): Promise<LinkedInEducation[]> {
    try {
      await this.enforceRateLimit();
      
      const response = await this.client.get(`/people/${profileId}/educations`, {
        params: {
          projection: '(elements*(id,schoolName,schoolId,degree,fieldOfStudy,startDate,endDate,grade,activities,description))'
        }
      });

      if (this.isErrorResponse(response.data)) {
        logger.warn(`Error fetching education for ${profileId}: ${response.data.error.message}`);
        return [];
      }

      return this.parseEducation(response.data.elements || []);
    } catch (error) {
      logger.error(`Error fetching education for ${profileId}:`, undefined, error);
      return [];
    }
  }

  /**
   * Get profile skills
   */
  private async getProfileSkills(profileId: string): Promise<any[]> {
    try {
      await this.enforceRateLimit();
      
      const response = await this.client.get(`/people/${profileId}/skills`, {
        params: {
          projection: '(elements*(id,name,endorsementCount))'
        }
      });

      if (this.isErrorResponse(response.data)) {
        logger.warn(`Error fetching skills for ${profileId}: ${response.data.error.message}`);
        return [];
      }

      return response.data.elements || [];
    } catch (error) {
      logger.error(`Error fetching skills for ${profileId}:`, undefined, error);
      return [];
    }
  }

  /**
   * Get profile certifications
   */
  private async getProfileCertifications(profileId: string): Promise<any[]> {
    try {
      await this.enforceRateLimit();
      
      const response = await this.client.get(`/people/${profileId}/certifications`, {
        params: {
          projection: '(elements*(id,name,authority,licenseNumber,startDate,endDate,url))'
        }
      });

      if (this.isErrorResponse(response.data)) {
        logger.warn(`Error fetching certifications for ${profileId}: ${response.data.error.message}`);
        return [];
      }

      return response.data.elements || [];
    } catch (error) {
      logger.error(`Error fetching certifications for ${profileId}:`, undefined, error);
      return [];
    }
  }

  /**
   * Get profile publications
   */
  private async getProfilePublications(profileId: string): Promise<any[]> {
    try {
      await this.enforceRateLimit();
      
      const response = await this.client.get(`/people/${profileId}/publications`, {
        params: {
          projection: '(elements*(id,name,publisher,publishedDate,description,url,authors))'
        }
      });

      if (this.isErrorResponse(response.data)) {
        logger.warn(`Error fetching publications for ${profileId}: ${response.data.error.message}`);
        return [];
      }

      return response.data.elements || [];
    } catch (error) {
      logger.error(`Error fetching publications for ${profileId}:`, undefined, error);
      return [];
    }
  }

  /**
   * Parse search results from LinkedIn API response
   */
  private parseSearchResults(data: any): LinkedInSearchResult[] {
    if (!data.elements) {
      return [];
    }

    return data.elements.map((element: any, index: number) => ({
      id: element.id || `search-${index}`,
      firstName: element.firstName || '',
      lastName: element.lastName || '',
      headline: element.headline,
      location: element.location?.name,
      industry: element.industry,
      profilePicture: element.profilePicture?.displayImage,
      publicProfileUrl: element.publicProfileUrl,
      relevanceScore: 1.0 - (index * 0.1) // Simple relevance scoring
    }));
  }

  /**
   * Parse profile data from LinkedIn API response
   */
  private parseProfile(data: any): LinkedInProfile {
    return {
      id: data.id,
      firstName: data.firstName || '',
      lastName: data.lastName || '',
      headline: data.headline,
      summary: data.summary,
      location: data.location ? {
        name: data.location.name || '',
        country: data.location.country || ''
      } : undefined,
      industry: data.industry,
      profilePicture: data.profilePicture?.displayImage,
      publicProfileUrl: data.publicProfileUrl
    };
  }

  /**
   * Parse positions data from LinkedIn API response
   */
  private parsePositions(elements: any[]): LinkedInPosition[] {
    return elements.map(element => ({
      id: element.id,
      title: element.title || '',
      companyName: element.companyName || '',
      companyId: element.companyId,
      location: element.location ? {
        name: element.location.name || '',
        country: element.location.country || ''
      } : undefined,
      description: element.description,
      startDate: {
        month: element.startDate?.month,
        year: element.startDate?.year || new Date().getFullYear()
      },
      endDate: element.endDate ? {
        month: element.endDate.month,
        year: element.endDate.year
      } : undefined,
      isCurrent: element.isCurrent || false
    }));
  }

  /**
   * Parse education data from LinkedIn API response
   */
  private parseEducation(elements: any[]): LinkedInEducation[] {
    return elements.map(element => ({
      id: element.id,
      schoolName: element.schoolName || '',
      schoolId: element.schoolId,
      degree: element.degree,
      fieldOfStudy: element.fieldOfStudy,
      startDate: element.startDate ? {
        month: element.startDate.month,
        year: element.startDate.year
      } : undefined,
      endDate: element.endDate ? {
        month: element.endDate.month,
        year: element.endDate.year
      } : undefined,
      grade: element.grade,
      activities: element.activities,
      description: element.description
    }));
  }

  /**
   * Create career timeline from LinkedIn professional data
   */
  createCareerTimeline(professionalData: LinkedInProfessionalData): LinkedInCareerTimeline {
    const events: LinkedInTimelineEvent[] = [];

    // Add position events
    professionalData.positions.forEach(position => {
      const startDate = new Date(position.startDate.year, (position.startDate.month || 1) - 1);
      const endDate = position.endDate 
        ? new Date(position.endDate.year, (position.endDate.month || 12) - 1)
        : new Date();

      events.push({
        id: position.id,
        type: 'position',
        title: position.title,
        organization: position.companyName,
        startDate,
        endDate: position.isCurrent ? undefined : endDate,
        duration: this.calculateDurationInMonths(startDate, endDate),
        description: position.description,
        location: position.location?.name,
        isCurrent: position.isCurrent
      });
    });

    // Add education events
    professionalData.education.forEach(education => {
      if (education.startDate) {
        const startDate = new Date(education.startDate.year, (education.startDate.month || 1) - 1);
        const endDate = education.endDate 
          ? new Date(education.endDate.year, (education.endDate.month || 12) - 1)
          : startDate;

        events.push({
          id: education.id,
          type: 'education',
          title: education.degree || 'Education',
          organization: education.schoolName,
          startDate,
          endDate,
          duration: this.calculateDurationInMonths(startDate, endDate),
          description: education.description,
          isCurrent: false
        });
      }
    });

    // Sort events by start date
    events.sort((a, b) => a.startDate.getTime() - b.startDate.getTime());

    // Calculate total career duration
    const totalDuration = events.reduce((total, event) => total + event.duration, 0);

    // Identify career gaps
    const careerGaps = this.identifyCareerGaps(events);

    return {
      events,
      totalDuration,
      careerGaps
    };
  }

  /**
   * Calculate duration between two dates in months
   */
  private calculateDurationInMonths(startDate: Date, endDate: Date): number {
    const yearDiff = endDate.getFullYear() - startDate.getFullYear();
    const monthDiff = endDate.getMonth() - startDate.getMonth();
    return Math.max(1, yearDiff * 12 + monthDiff);
  }

  /**
   * Identify gaps in career timeline
   */
  private identifyCareerGaps(events: LinkedInTimelineEvent[]): LinkedInCareerGap[] {
    const gaps: LinkedInCareerGap[] = [];
    const workEvents = events.filter(e => e.type === 'position').sort((a, b) => a.startDate.getTime() - b.startDate.getTime());

    for (let i = 0; i < workEvents.length - 1; i++) {
      const currentEvent = workEvents[i];
      const nextEvent = workEvents[i + 1];
      
      if (currentEvent.endDate && nextEvent.startDate) {
        const gapStart = new Date(currentEvent.endDate);
        const gapEnd = new Date(nextEvent.startDate);
        const gapDuration = this.calculateDurationInMonths(gapStart, gapEnd);

        // Only consider gaps longer than 1 month
        if (gapDuration > 1) {
          gaps.push({
            startDate: gapStart,
            endDate: gapEnd,
            duration: gapDuration,
            type: 'employment'
          });
        }
      }
    }

    return gaps;
  }

  /**
   * Get professional data by searching for a person's name
   */
  async getProfessionalDataByName(personName: string): Promise<LinkedInProfessionalData | null> {
    try {
      // Search for profiles matching the name
      const searchResults = await this.searchProfiles(personName, 5);
      
      if (searchResults.length === 0) {
        logger.warn(`No LinkedIn profiles found for: ${personName}`);
        return null;
      }

      // Get the most relevant result (first one)
      const bestMatch = searchResults[0];
      if (!bestMatch) {
        return null;
      }
      
      // Fetch detailed professional data
      const professionalData = await this.getProfileById(bestMatch.id);
      
      return professionalData;
      
    } catch (error) {
      logger.error(`Error getting LinkedIn professional data for ${personName}:`, undefined, error);
      return null;
    }
  }

  /**
   * Check if LinkedIn API is available and properly configured
   */
  async checkApiAvailability(): Promise<boolean> {
    try {
      if (!this.accessToken) {
        logger.warn('LinkedIn API access token not configured');
        return false;
      }

      // Make a simple API call to check connectivity
      await this.enforceRateLimit();
      const response = await this.client.get('/me', {
        params: { projection: '(id)' }
      });

      return response.status === 200;
    } catch (error) {
      logger.error('LinkedIn API availability check failed:', undefined, error);
      return false;
    }
  }
}

// Export singleton instance
export const linkedInService = new LinkedInService();