import axios from 'axios';
import logger from '../utils/logger';
import {
  WikipediaSearchResponse,
  WikipediaPageResponse,
  WikipediaImageResponse,
  BiographicalData,
  WikipediaApiError,
  WikipediaSearchResult
} from '../types/wikipedia';

export class WikipediaService {
  private client: any;
  private readonly baseUrl = 'https://en.wikipedia.org/w/api.php';
  private readonly userAgent = 'KnowIt-App/1.0 (https://github.com/knowit-app)';
  private readonly requestDelay = 100; // 100ms between requests to respect rate limits
  private lastRequestTime = 0;

  constructor() {
    this.client = axios.create({
      baseURL: this.baseUrl,
      timeout: 10000,
      headers: {
        'User-Agent': this.userAgent,
        'Accept': 'application/json'
      }
    });

    // Add response interceptor for error handling
    this.client.interceptors.response.use(
      (response: any) => response,
      (error: any) => {
        logger.error('Wikipedia API error:', undefined, {
          url: error.config?.url,
          status: error.response?.status,
          message: error.message
        });
        throw error;
      }
    );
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
   * Search for Wikipedia articles by title
   */
  async searchArticles(query: string, limit: number = 10): Promise<WikipediaSearchResult[]> {
    try {
      await this.enforceRateLimit();
      
      const params = {
        action: 'query',
        list: 'search',
        srsearch: query,
        srlimit: limit,
        srprop: 'size|wordcount|timestamp|snippet',
        format: 'json',
        origin: '*'
      };

      logger.info(`Searching Wikipedia for: ${query}`);
      
      const response = await this.client.get('', { params });
      
      if (this.isErrorResponse(response.data)) {
        throw new Error(`Wikipedia API error: ${response.data.error.info}`);
      }

      const results = response.data.query.search;
      logger.info(`Found ${results.length} Wikipedia search results for: ${query}`);
      
      return results;
    } catch (error) {
      logger.error('Error searching Wikipedia:', undefined, error);
      throw new Error(`Failed to search Wikipedia: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Get detailed page content including extract and metadata
   */
  async getPageContent(title: string): Promise<BiographicalData | null> {
    try {
      await this.enforceRateLimit();
      
      const params = {
        action: 'query',
        titles: title,
        prop: 'extracts|info|images|categories',
        exintro: true,
        explaintext: true,
        exsectionformat: 'plain',
        inprop: 'url',
        imlimit: 10,
        cllimit: 50,
        format: 'json',
        origin: '*'
      };

      logger.info(`Fetching Wikipedia page content for: ${title}`);
      
      const response = await this.client.get('', { params });
      
      if (this.isErrorResponse(response.data)) {
        throw new Error(`Wikipedia API error: ${response.data.error.info}`);
      }

      const pages = response.data.query.pages;
      const pageId = Object.keys(pages)[0];
      
      if (pageId === '-1') {
        logger.warn(`Wikipedia page not found: ${title}`);
        return null;
      }

      const page = pages[pageId as keyof typeof pages];
      
      // Extract images if available
      const images = await this.getPageImages(title);
      
      const biographicalData: BiographicalData = {
        title: page.title,
        extract: page.extract || '',
        fullUrl: page.fullurl || '',
        lastModified: page.touched || '',
        images: images,
        categories: [], // Will be populated from categories prop if available
        infobox: (await this.extractInfobox(title)) || {}
      };

      logger.info(`Successfully fetched biographical data for: ${title}`);
      return biographicalData;
      
    } catch (error) {
      logger.error(`Error fetching Wikipedia page content for ${title}:`, undefined, error);
      throw new Error(`Failed to fetch page content: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Get images from a Wikipedia page
   */
  async getPageImages(title: string, limit: number = 5): Promise<string[]> {
    try {
      await this.enforceRateLimit();
      
      const params = {
        action: 'query',
        titles: title,
        prop: 'images',
        imlimit: limit,
        format: 'json',
        origin: '*'
      };

      const response = await this.client.get('', { params });
      
      if (this.isErrorResponse(response.data)) {
        return [];
      }

      const pages = response.data.query.pages;
      const pageId = Object.keys(pages)[0];
      const page = pages[pageId as keyof typeof pages];
      
      if (pageId === '-1' || !page?.images) {
        return [];
      }

      // Get image URLs
      const imageUrls: string[] = [];
      for (const image of page.images || []) {
        const imageUrl = await this.getImageUrl(image.title);
        if (imageUrl) {
          imageUrls.push(imageUrl);
        }
      }

      return imageUrls;
      
    } catch (error) {
      logger.error(`Error fetching images for ${title}:`, undefined, error);
      return [];
    }
  }

  /**
   * Get the actual URL of an image file
   */
  private async getImageUrl(imageTitle: string): Promise<string | null> {
    try {
      await this.enforceRateLimit();
      
      const params = {
        action: 'query',
        titles: imageTitle,
        prop: 'imageinfo',
        iiprop: 'url',
        format: 'json',
        origin: '*'
      };

      const response = await this.client.get('', { params });
      
      if (this.isErrorResponse(response.data)) {
        return null;
      }

      const pages = response.data.query.pages;
      const pageId = Object.keys(pages)[0];
      const page = pages[pageId as keyof typeof pages];
      
      if (pageId === '-1' || !page?.imageinfo) {
        return null;
      }

      return page.imageinfo[0].url;
      
    } catch (error) {
      logger.error(`Error fetching image URL for ${imageTitle}:`, undefined, error);
      return null;
    }
  }

  /**
   * Extract infobox data from a Wikipedia page
   */
  private async extractInfobox(title: string): Promise<{ [key: string]: string } | undefined> {
    try {
      await this.enforceRateLimit();
      
      const params = {
        action: 'query',
        titles: title,
        prop: 'revisions',
        rvprop: 'content',
        rvslots: 'main',
        format: 'json',
        origin: '*'
      };

      const response = await this.client.get('', { params });
      
      if (this.isErrorResponse(response.data)) {
        return undefined;
      }

      const pages = response.data.query.pages;
      const pageId = Object.keys(pages)[0];
      const page = pages[pageId as keyof typeof pages];
      
      if (pageId === '-1' || !page?.revisions) {
        return undefined;
      }

      const content = page.revisions[0].slots.main['*'];
      
      // Basic infobox extraction (simplified)
      const infoboxMatch = content.match(/\{\{Infobox[^}]+\}\}/gi);
      if (!infoboxMatch) {
        return undefined;
      }

      // This is a simplified extraction - in a real implementation,
      // you'd want to use a proper MediaWiki parser
      const infobox: { [key: string]: string } = {};
      const lines = infoboxMatch[0].split('\n');
      
      for (const line of lines) {
        const match = line.match(/\|\s*([^=]+)\s*=\s*(.+)/);
        if (match) {
          const key = match[1].trim();
          const value = match[2].trim();
          infobox[key] = value;
        }
      }

      return infobox;
      
    } catch (error) {
      logger.error(`Error extracting infobox for ${title}:`, undefined, error);
      return undefined;
    }
  }

  /**
   * Parse biographical information from Wikipedia extract
   */
  parseBiographicalInfo(extract: string): {
    birthDate?: string;
    birthPlace?: string;
    deathDate?: string;
    occupation?: string;
    nationality?: string;
  } {
    const info: any = {};

    try {
      // Extract birth date patterns
      const birthPatterns = [
        /born\s+(?:on\s+)?(\d{1,2}\s+\w+\s+\d{4})/i,
        /born\s+(?:on\s+)?(\w+\s+\d{1,2},?\s+\d{4})/i,
        /born\s+(?:on\s+)?(\d{4})/i,
        /\(born\s+(\d{1,2}\s+\w+\s+\d{4})\)/i,
        /\(born\s+(\w+\s+\d{1,2},?\s+\d{4})\)/i
      ];

      for (const pattern of birthPatterns) {
        const match = extract.match(pattern);
        if (match) {
          info.birthDate = match[1];
          break;
        }
      }

      // Extract birth place
      const birthPlacePattern = /born\s+(?:on\s+)?(?:\d{1,2}\s+\w+\s+\d{4}|[\w\s,]+\d{4})\s+in\s+([^,.]+(?:,[^,.]+)*)/i;
      const birthPlaceMatch = extract.match(birthPlacePattern);
      if (birthPlaceMatch && birthPlaceMatch[1]) {
        info.birthPlace = birthPlaceMatch[1].trim();
      }

      // Extract death date
      const deathPatterns = [
        /died\s+(?:on\s+)?(\d{1,2}\s+\w+\s+\d{4})/i,
        /died\s+(?:on\s+)?(\w+\s+\d{1,2},?\s+\d{4})/i,
        /\(.*?–\s*(\d{4})\)/i
      ];

      for (const pattern of deathPatterns) {
        const match = extract.match(pattern);
        if (match) {
          info.deathDate = match[1];
          break;
        }
      }

      // Extract occupation (first sentence often contains this)
      const firstSentence = extract.split('.')[0];
      if (firstSentence) {
        const occupationPatterns = [
          /(?:is|was)\s+an?\s+([^,.]+(?:and\s+[^,.]+)*)/i,
          /(?:is|was)\s+a\s+([^,.]+)/i
        ];

        for (const pattern of occupationPatterns) {
          const match = firstSentence.match(pattern);
          if (match && match[1]) {
            info.occupation = match[1].trim();
            break;
          }
        }
      }

      // Extract nationality
      const nationalityPatterns = [
        /(?:is|was)\s+a\s+(\w+)-born/i,
        /(?:is|was)\s+a\s+(\w+)\s+theoretical\s+physicist/i,
        /(?:is|was)\s+an?\s+(\w+)\s+(?:actor|writer|politician|scientist|artist|physicist|mathematician|engineer)/i,
        /(\w+)\s+(?:actor|writer|politician|scientist|artist|physicist|mathematician|engineer)/i
      ];

      for (const pattern of nationalityPatterns) {
        const match = extract.match(pattern);
        if (match && match[1]) {
          info.nationality = match[1];
          break;
        }
      }

      logger.info('Parsed biographical info:', info);
      return info;
      
    } catch (error) {
      logger.error('Error parsing biographical information:', undefined, error);
      return {};
    }
  }

  /**
   * Check if response contains an error
   */
  private isErrorResponse(data: any): data is WikipediaApiError {
    return data && data.error;
  }

  /**
   * Get comprehensive biographical data for a person
   */
  async getBiographicalData(personName: string): Promise<BiographicalData | null> {
    try {
      // First search for the person
      const searchResults = await this.searchArticles(personName, 5);
      
      if (searchResults.length === 0) {
        logger.warn(`No Wikipedia articles found for: ${personName}`);
        return null;
      }

      // Get the most relevant result (first one)
      const bestMatch = searchResults[0];
      if (!bestMatch) {
        return null;
      }
      
      // Fetch detailed content
      const pageContent = await this.getPageContent(bestMatch.title);
      
      if (!pageContent) {
        return null;
      }

      // Parse biographical information from the extract
      const parsedInfo = this.parseBiographicalInfo(pageContent.extract);
      
      // Enhance the biographical data with parsed information
      const enhancedData: BiographicalData = {
        ...pageContent,
        infobox: {
          ...pageContent.infobox,
          ...parsedInfo
        }
      };

      return enhancedData;
      
    } catch (error) {
      logger.error(`Error getting biographical data for ${personName}:`, undefined, error);
      throw error;
    }
  }
}

// Export singleton instance
export const wikipediaService = new WikipediaService();