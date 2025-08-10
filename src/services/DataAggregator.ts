import logger from '../utils/logger';
import { wikipediaService } from './WikipediaService';
import { linkedInService } from './LinkedInService';
import { academicService } from './AcademicService';
import { WebScrapingService } from './WebScrapingService';
import { IPersonProfile } from '../models/PersonProfile';
import { BiographicalData } from '../types/wikipedia';
import { LinkedInProfessionalData } from '../types/linkedin';
import { AcademicProfile } from '../types/academic';
import { NewsArticle } from '../types/scraping';

/**
 * Raw data from all external sources before processing
 */
export interface RawPersonData {
  wikipedia?: BiographicalData | null;
  linkedin?: LinkedInProfessionalData | null;
  academic?: AcademicProfile | null;
  news?: NewsArticle[];
  scraping?: any[];
}

/**
 * Confidence scoring configuration
 */
interface ConfidenceConfig {
  wikipedia: number;
  linkedin: number;
  academic: number;
  news: number;
  scraping: number;
}

/**
 * Data conflict resolution result
 */
interface ConflictResolution {
  resolvedValue: any;
  confidence: number;
  sources: string[];
  conflicts: Array<{
    source: string;
    value: any;
    confidence: number;
  }>;
}

/**
 * Core data aggregation service that fetches, processes, and structures
 * person data from multiple external sources with parallel API calling,
 * conflict resolution, and confidence scoring.
 */
export class DataAggregator {
  private webScrapingService: WebScrapingService;
  private confidenceWeights: ConfidenceConfig;
  private readonly maxConcurrentRequests = 5;
  private readonly requestTimeout = 30000; // 30 seconds

  constructor() {
    this.webScrapingService = new WebScrapingService();
    
    // Configure confidence weights based on source reliability
    this.confidenceWeights = {
      wikipedia: 0.9,
      linkedin: 0.8,
      academic: 0.85,
      news: 0.7,
      scraping: 0.6
    };
  }

  /**
   * Fetch person data from all available sources in parallel
   * Requirements: 7.1, 7.2, 7.3, 7.4
   */
  async fetchPersonData(personName: string): Promise<RawPersonData> {
    logger.info(`Starting data aggregation for: ${personName}`);
    
    try {
      // Create promises for all data sources
      const fetchPromises = [
        this.fetchWithTimeout('wikipedia', () => wikipediaService.getBiographicalData(personName)),
        this.fetchWithTimeout('linkedin', () => linkedInService.getProfessionalDataByName(personName)),
        this.fetchWithTimeout('academic', () => academicService.getAcademicProfile(personName)),
        this.fetchWithTimeout('news', () => this.webScrapingService.scrapeNewsAboutPerson(personName)),
      ];

      // Execute all requests in parallel with Promise.allSettled for resilience
      const results = await Promise.allSettled(fetchPromises);
      
      // Process results and handle failures gracefully
      const rawData: RawPersonData = {};
      
      results.forEach((result, index) => {
        const sources = ['wikipedia', 'linkedin', 'academic', 'news'];
        const sourceKey = sources[index];
        
        if (sourceKey && result.status === 'fulfilled') {
          const data = result.value;
          if (data !== null && data !== undefined) {
            (rawData as any)[sourceKey] = data;
            logger.info(`Successfully fetched ${sourceKey} data for: ${personName}`);
          } else {
            logger.warn(`No ${sourceKey} data found for: ${personName}`);
          }
        } else if (sourceKey) {
          logger.error(`Failed to fetch ${sourceKey} data for ${personName}:`, undefined, result.status === 'rejected' ? result.reason : 'Unknown error');
          // Continue with other sources - don't fail the entire aggregation
        }
      });

      // Log aggregation summary
      const sourcesFound = Object.keys(rawData).length;
      logger.info(`Data aggregation completed for ${personName}. Sources found: ${sourcesFound}/4`);
      
      return rawData;
      
    } catch (error) {
      logger.error(`Critical error in data aggregation for ${personName}:`, undefined, error);
      throw new Error(`Data aggregation failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Wrapper for API calls with timeout and error handling
   */
  private async fetchWithTimeout<T>(
    sourceName: string, 
    fetchFunction: () => Promise<T>
  ): Promise<T | null> {
    try {
      const timeoutPromise = new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error(`${sourceName} request timeout`)), this.requestTimeout);
      });

      const result = await Promise.race([fetchFunction(), timeoutPromise]);
      return result;
    } catch (error) {
      logger.error(`Error fetching ${sourceName} data:`, undefined, error);
      return null;
    }
  }

  /**
   * Resolve conflicts between different data sources for the same field
   */
  private resolveDataConflicts(
    fieldName: string,
    sourceValues: Array<{ source: string; value: any; confidence: number }>
  ): ConflictResolution {
    if (sourceValues.length === 0) {
      return {
        resolvedValue: null,
        confidence: 0,
        sources: [],
        conflicts: []
      };
    }

    if (sourceValues.length === 1) {
      const single = sourceValues[0];
      return {
        resolvedValue: single?.value || null,
        confidence: single?.confidence || 0,
        sources: [single?.source || 'unknown'],
        conflicts: []
      };
    }

    // Sort by confidence score (highest first)
    const sortedValues = sourceValues.sort((a, b) => b.confidence - a.confidence);
    
    // Check for consensus (same value from multiple sources)
    const valueGroups = new Map<string, Array<{ source: string; confidence: number }>>();
    
    sortedValues.forEach(item => {
      const key = JSON.stringify(item.value);
      if (!valueGroups.has(key)) {
        valueGroups.set(key, []);
      }
      valueGroups.get(key)!.push({ source: item.source, confidence: item.confidence });
    });

    // Find the value with highest combined confidence
    let bestValue: any = null;
    let bestConfidence = 0;
    let bestSources: string[] = [];
    
    for (const [valueKey, sources] of valueGroups.entries()) {
      const value = JSON.parse(valueKey);
      const combinedConfidence = sources.reduce((sum, s) => sum + s.confidence, 0) / sources.length;
      const consensusBonus = sources.length > 1 ? 0.1 * (sources.length - 1) : 0;
      const finalConfidence = Math.min(combinedConfidence + consensusBonus, 1.0);
      
      if (finalConfidence > bestConfidence) {
        bestValue = value;
        bestConfidence = finalConfidence;
        bestSources = sources.map(s => s.source);
      }
    }

    // Identify conflicts (other values)
    const conflicts = sortedValues
      .filter(item => JSON.stringify(item.value) !== JSON.stringify(bestValue))
      .map(item => ({
        source: item.source,
        value: item.value,
        confidence: item.confidence
      }));

    logger.debug(`Resolved conflict for ${fieldName}: resolved=${bestValue}, confidence=${bestConfidence}, sources=${bestSources.join(',')}, conflicts=${conflicts.length}`);

    return {
      resolvedValue: bestValue,
      confidence: bestConfidence,
      sources: bestSources,
      conflicts
    };
  }

  /**
   * Calculate confidence score for a data point based on source and corroboration
   */
  private calculateConfidence(
    source: keyof ConfidenceConfig,
    hasCorroboration: boolean = false,
    corroborationCount: number = 0
  ): number {
    let baseConfidence = this.confidenceWeights[source];
    
    // Add corroboration bonus
    if (hasCorroboration) {
      const corroborationBonus = Math.min(corroborationCount * 0.05, 0.2); // Max 20% bonus
      baseConfidence = Math.min(baseConfidence + corroborationBonus, 0.99);
    }
    
    return baseConfidence;
  }

  /**
   * Calculate combined confidence from multiple sources with corroboration bonus
   * Requirements: 10.2
   */
  private calculateCombinedConfidence(sources: any[]): number {
    if (sources.length === 0) return 0;
    if (sources.length === 1) return sources[0].confidence;
    
    // Calculate weighted average confidence
    const totalConfidence = sources.reduce((sum, source) => sum + source.confidence, 0);
    const avgConfidence = totalConfidence / sources.length;
    
    // Add corroboration bonus based on number of sources
    const corroborationBonus = Math.min((sources.length - 1) * 0.05, 0.2); // Max 20% bonus
    
    // Final confidence capped at 0.99
    return Math.min(avgConfidence + corroborationBonus, 0.99);
  }

  /**
   * Extract and normalize biographical information from raw data
   */
  private extractBiographicalInfo(rawData: RawPersonData): any {
    const bioSources: Array<{ source: string; value: any; confidence: number }> = [];
    
    // Extract from Wikipedia
    if (rawData.wikipedia) {
      const wiki = rawData.wikipedia;
      const parsedInfo = wikipediaService.parseBiographicalInfo(wiki.extract);
      
      bioSources.push({
        source: 'wikipedia',
        value: {
          fullName: wiki.title,
          birthDate: parsedInfo.birthDate ? new Date(parsedInfo.birthDate) : undefined,
          birthPlace: parsedInfo.birthPlace,
          deathDate: parsedInfo.deathDate ? new Date(parsedInfo.deathDate) : undefined,
          nationality: parsedInfo.nationality,
          occupation: parsedInfo.occupation,
          biography: wiki.extract
        },
        confidence: this.calculateConfidence('wikipedia')
      });
    }

    // Extract from LinkedIn
    if (rawData.linkedin) {
      const linkedin = rawData.linkedin;
      bioSources.push({
        source: 'linkedin',
        value: {
          fullName: `${linkedin.profile.firstName} ${linkedin.profile.lastName}`.trim(),
          currentRole: linkedin.profile.headline,
          occupation: linkedin.profile.industry,
          biography: linkedin.profile.summary
        },
        confidence: this.calculateConfidence('linkedin')
      });
    }

    // Extract from Academic
    if (rawData.academic) {
      const academic = rawData.academic;
      bioSources.push({
        source: 'academic',
        value: {
          fullName: academic.personName,
          occupation: 'Academic/Researcher',
          currentRole: academic.affiliations[0] || 'Researcher'
        },
        confidence: this.calculateConfidence('academic')
      });
    }

    // Resolve conflicts and merge biographical data
    const fields = ['fullName', 'birthDate', 'birthPlace', 'deathDate', 'nationality', 'occupation', 'currentRole', 'biography'];
    const resolvedBio: any = {};
    
    fields.forEach(field => {
      const fieldValues = bioSources
        .map(source => ({
          source: source.source,
          value: source.value[field],
          confidence: source.confidence
        }))
        .filter(item => item.value !== undefined && item.value !== null);
      
      if (fieldValues.length > 0) {
        const resolution = this.resolveDataConflicts(field, fieldValues);
        resolvedBio[field] = resolution.resolvedValue;
      }
    });

    return resolvedBio;
  }

  /**
   * Extract and normalize education information from raw data with source attribution
   * Requirements: 10.1, 10.4
   */
  private extractEducationInfo(rawData: RawPersonData): any[] {
    const educationRecords: any[] = [];
    
    // Extract from LinkedIn with enhanced source attribution
    if (rawData.linkedin?.education) {
      rawData.linkedin.education.forEach(edu => {
        educationRecords.push({
          institution: edu.schoolName,
          degree: edu.degree,
          major: edu.fieldOfStudy,
          startYear: edu.startDate?.year,
          endYear: edu.endDate?.year,
          description: edu.description,
          source: 'linkedin',
          sourceUrl: rawData.linkedin?.profile?.publicProfileUrl,
          confidence: this.calculateConfidence('linkedin'),
          sourceAttribution: {
            source: 'LinkedIn',
            url: rawData.linkedin?.profile?.publicProfileUrl,
            fetchedAt: new Date(),
            dataPoint: `Education: ${edu.schoolName}`,
            credibilityScore: this.confidenceWeights.linkedin
          },
          rawData: {
            originalData: edu,
            extractedAt: new Date()
          }
        });
      });
    }

    // Extract from Academic with enhanced source attribution
    if (rawData.academic?.educationHistory) {
      rawData.academic.educationHistory.forEach(edu => {
        educationRecords.push({
          institution: edu.institution,
          degree: edu.degree,
          major: edu.field,
          startYear: edu.startYear,
          endYear: edu.endYear,
          source: 'academic',
          sourceUrl: edu.source,
          confidence: edu.confidence,
          sourceAttribution: {
            source: 'Academic Database',
            url: edu.source,
            fetchedAt: new Date(),
            dataPoint: `Education: ${edu.institution}`,
            credibilityScore: this.confidenceWeights.academic
          },
          rawData: {
            originalData: edu,
            extractedAt: new Date()
          }
        });
      });
    }

    // Deduplicate and resolve conflicts in education data
    return this.deduplicateEducationRecords(educationRecords);
  }

  /**
   * Deduplicate education records and resolve conflicts
   * Requirements: 10.2, 10.3
   */
  private deduplicateEducationRecords(records: any[]): any[] {
    const institutionGroups = new Map<string, any[]>();
    
    // Group by institution name (normalized)
    records.forEach(record => {
      const normalizedInstitution = record.institution.toLowerCase().trim();
      if (!institutionGroups.has(normalizedInstitution)) {
        institutionGroups.set(normalizedInstitution, []);
      }
      institutionGroups.get(normalizedInstitution)!.push(record);
    });
    
    const deduplicatedRecords: any[] = [];
    
    for (const [institution, groupRecords] of institutionGroups.entries()) {
      if (groupRecords.length === 1) {
        deduplicatedRecords.push(groupRecords[0]);
      } else {
        // Resolve conflicts between multiple sources for same institution
        const resolvedRecord = this.resolveEducationConflicts(groupRecords);
        deduplicatedRecords.push(resolvedRecord);
      }
    }
    
    return deduplicatedRecords;
  }

  /**
   * Resolve conflicts in education data from multiple sources
   */
  private resolveEducationConflicts(conflictingRecords: any[]): any {
    const sortedRecords = conflictingRecords.sort((a, b) => b.confidence - a.confidence);
    const primaryRecord = sortedRecords[0];
    
    // Merge data from all sources
    const mergedRecord = {
      ...primaryRecord,
      sources: conflictingRecords.map(r => r.source),
      sourceAttributions: conflictingRecords.map(r => r.sourceAttribution),
      confidence: this.calculateCombinedConfidence(conflictingRecords),
      conflictResolution: {
        hasConflicts: conflictingRecords.length > 1,
        alternativeVersions: sortedRecords.slice(1).map(r => ({
          source: r.source,
          degree: r.degree,
          major: r.major,
          startYear: r.startYear,
          endYear: r.endYear,
          confidence: r.confidence
        })),
        resolutionMethod: 'highest_confidence_with_merge',
        resolvedAt: new Date()
      }
    };
    
    // Use most complete data for each field
    if (!mergedRecord.degree) {
      const recordWithDegree = conflictingRecords.find(r => r.degree);
      if (recordWithDegree) mergedRecord.degree = recordWithDegree.degree;
    }
    
    if (!mergedRecord.major) {
      const recordWithMajor = conflictingRecords.find(r => r.major);
      if (recordWithMajor) mergedRecord.major = recordWithMajor.major;
    }
    
    return mergedRecord;
  }

  /**
   * Extract and normalize career information from raw data with source attribution
   * Requirements: 10.1, 10.4
   */
  private extractCareerInfo(rawData: RawPersonData): any[] {
    const careerMilestones: any[] = [];
    
    // Extract from LinkedIn with enhanced source attribution
    if (rawData.linkedin?.positions) {
      rawData.linkedin.positions.forEach(position => {
        careerMilestones.push({
          title: position.title,
          company: position.companyName,
          startDate: position.startDate ? new Date(position.startDate.year, (position.startDate.month || 1) - 1) : undefined,
          endDate: position.endDate ? new Date(position.endDate.year, (position.endDate.month || 12) - 1) : undefined,
          isCurrent: position.isCurrent,
          description: position.description,
          location: position.location?.name,
          source: 'linkedin',
          sourceUrl: rawData.linkedin?.profile?.publicProfileUrl,
          confidence: this.calculateConfidence('linkedin'),
          sourceAttribution: {
            source: 'LinkedIn',
            url: rawData.linkedin?.profile?.publicProfileUrl,
            fetchedAt: new Date(),
            dataPoint: `Career: ${position.title} at ${position.companyName}`,
            credibilityScore: this.confidenceWeights.linkedin
          },
          rawData: {
            originalData: position,
            extractedAt: new Date()
          }
        });
      });
    }

    // Extract from news articles for career milestones
    if (rawData.news && rawData.news.length > 0) {
      rawData.news.forEach(article => {
        // Extract career-related information from news articles
        const careerKeywords = ['appointed', 'promoted', 'joined', 'hired', 'ceo', 'cto', 'director', 'manager'];
        const hasCareerInfo = careerKeywords.some(keyword => 
          article.title.toLowerCase().includes(keyword) || 
          article.content.toLowerCase().includes(keyword)
        );
        
        if (hasCareerInfo) {
          careerMilestones.push({
            title: this.extractJobTitleFromNews(article),
            company: this.extractCompanyFromNews(article),
            startDate: article.publishedDate ? new Date(article.publishedDate) : undefined,
            description: article.content.substring(0, 200) + '...',
            source: 'news',
            sourceUrl: article.url,
            confidence: this.calculateConfidence('news'),
            sourceAttribution: {
              source: 'News Article',
              url: article.url,
              fetchedAt: new Date(),
              dataPoint: `Career milestone from news`,
              credibilityScore: this.confidenceWeights.news
            },
            rawData: {
              originalData: article,
              extractedAt: new Date()
            }
          });
        }
      });
    }

    // Deduplicate and resolve conflicts in career data
    return this.deduplicateCareerMilestones(careerMilestones);
  }

  /**
   * Extract job title from news article content
   */
  private extractJobTitleFromNews(article: any): string {
    const titlePatterns = [
      /appointed\s+as\s+([^,.\n]+)/i,
      /promoted\s+to\s+([^,.\n]+)/i,
      /new\s+([^,.\n]+)\s+at/i,
      /hired\s+as\s+([^,.\n]+)/i
    ];
    
    const content = `${article.title} ${article.content}`;
    
    for (const pattern of titlePatterns) {
      const match = content.match(pattern);
      if (match && match[1]) {
        return match[1].trim();
      }
    }
    
    return 'Position mentioned in news';
  }

  /**
   * Extract company name from news article content
   */
  private extractCompanyFromNews(article: any): string {
    const companyPatterns = [
      /at\s+([A-Z][a-zA-Z\s&]+(?:Inc|Corp|LLC|Ltd)?)/,
      /joined\s+([A-Z][a-zA-Z\s&]+(?:Inc|Corp|LLC|Ltd)?)/,
      /([A-Z][a-zA-Z\s&]+(?:Inc|Corp|LLC|Ltd)?)\s+announced/
    ];
    
    const content = `${article.title} ${article.content}`;
    
    for (const pattern of companyPatterns) {
      const match = content.match(pattern);
      if (match && match[1]) {
        return match[1].trim();
      }
    }
    
    return 'Company mentioned in news';
  }

  /**
   * Deduplicate career milestones and resolve conflicts
   * Requirements: 10.2, 10.3
   */
  private deduplicateCareerMilestones(milestones: any[]): any[] {
    const companyGroups = new Map<string, any[]>();
    
    // Group by company and approximate time period
    milestones.forEach(milestone => {
      const key = this.generateCareerKey(milestone);
      if (!companyGroups.has(key)) {
        companyGroups.set(key, []);
      }
      companyGroups.get(key)!.push(milestone);
    });
    
    const deduplicatedMilestones: any[] = [];
    
    for (const [key, groupMilestones] of companyGroups.entries()) {
      if (groupMilestones.length === 1) {
        deduplicatedMilestones.push(groupMilestones[0]);
      } else {
        const resolvedMilestone = this.resolveCareerConflicts(groupMilestones);
        deduplicatedMilestones.push(resolvedMilestone);
      }
    }
    
    return deduplicatedMilestones.sort((a, b) => {
      const dateA = a.startDate || new Date(0);
      const dateB = b.startDate || new Date(0);
      return dateA.getTime() - dateB.getTime();
    });
  }

  /**
   * Generate key for grouping similar career milestones
   */
  private generateCareerKey(milestone: any): string {
    const company = milestone.company.toLowerCase().replace(/[^a-z0-9]/g, '');
    const year = milestone.startDate ? milestone.startDate.getFullYear() : 'unknown';
    return `${company}_${year}`;
  }

  /**
   * Resolve conflicts in career data from multiple sources
   */
  private resolveCareerConflicts(conflictingMilestones: any[]): any {
    const sortedMilestones = conflictingMilestones.sort((a, b) => b.confidence - a.confidence);
    const primaryMilestone = sortedMilestones[0];
    
    return {
      ...primaryMilestone,
      sources: conflictingMilestones.map(m => m.source),
      sourceAttributions: conflictingMilestones.map(m => m.sourceAttribution),
      confidence: this.calculateCombinedConfidence(conflictingMilestones),
      conflictResolution: {
        hasConflicts: conflictingMilestones.length > 1,
        alternativeVersions: sortedMilestones.slice(1).map(m => ({
          source: m.source,
          title: m.title,
          startDate: m.startDate,
          endDate: m.endDate,
          description: m.description,
          confidence: m.confidence
        })),
        resolutionMethod: 'highest_confidence_with_merge',
        resolvedAt: new Date()
      }
    };
  }

  /**
   * Extract and normalize achievements from raw data with source attribution
   * Requirements: 10.1, 10.4
   */
  private extractAchievements(rawData: RawPersonData): any[] {
    const achievements: any[] = [];
    
    // Extract from Academic (publications as achievements) with enhanced source attribution
    if (rawData.academic?.publications) {
      rawData.academic.publications.slice(0, 10).forEach(pub => { // Limit to top 10
        achievements.push({
          title: pub.title,
          type: 'publication',
          date: pub.year ? new Date(pub.year, 0) : undefined,
          description: `Published in ${pub.venue}`,
          organization: pub.venue,
          significance: pub.citationCount && pub.citationCount > 100 ? 'international' : 
                       pub.citationCount && pub.citationCount > 10 ? 'national' : 'local',
          externalLinks: pub.url ? [{
            url: pub.url,
            title: pub.title,
            source: 'academic'
          }] : [],
          source: 'academic',
          sourceUrl: pub.url,
          confidence: pub.confidence,
          sourceAttribution: {
            source: 'Academic Database',
            url: pub.url,
            fetchedAt: new Date(),
            dataPoint: `Publication: ${pub.title}`,
            credibilityScore: this.confidenceWeights.academic
          },
          metadata: {
            citationCount: pub.citationCount,
            venue: pub.venue,
            year: pub.year,
            authors: pub.authors
          },
          rawData: {
            originalData: pub,
            extractedAt: new Date()
          }
        });
      });
    }

    // Extract from LinkedIn (certifications as achievements) with enhanced source attribution
    if (rawData.linkedin?.certifications) {
      rawData.linkedin.certifications.forEach(cert => {
        achievements.push({
          title: cert.name,
          type: 'recognition',
          date: cert.startDate ? new Date(cert.startDate.year, (cert.startDate.month || 1) - 1) : undefined,
          organization: cert.authority,
          externalLinks: cert.url ? [{
            url: cert.url,
            title: cert.name,
            source: 'linkedin'
          }] : [],
          source: 'linkedin',
          sourceUrl: rawData.linkedin?.profile?.publicProfileUrl,
          confidence: this.calculateConfidence('linkedin'),
          sourceAttribution: {
            source: 'LinkedIn',
            url: rawData.linkedin?.profile?.publicProfileUrl,
            fetchedAt: new Date(),
            dataPoint: `Certification: ${cert.name}`,
            credibilityScore: this.confidenceWeights.linkedin
          },
          metadata: {
            authority: cert.authority,
            licenseNumber: cert.licenseNumber,
            expirationDate: cert.endDate
          },
          rawData: {
            originalData: cert,
            extractedAt: new Date()
          }
        });
      });
    }

    // Extract achievements from news articles
    if (rawData.news && rawData.news.length > 0) {
      rawData.news.forEach(article => {
        const achievementKeywords = ['award', 'recognition', 'honor', 'prize', 'achievement', 'winner', 'recipient'];
        const hasAchievementInfo = achievementKeywords.some(keyword => 
          article.title.toLowerCase().includes(keyword) || 
          article.content.toLowerCase().includes(keyword)
        );
        
        if (hasAchievementInfo) {
          achievements.push({
            title: this.extractAchievementTitleFromNews(article),
            type: 'award',
            date: article.publishedDate ? new Date(article.publishedDate) : undefined,
            description: article.content.substring(0, 200) + '...',
            organization: this.extractOrganizationFromNews(article),
            significance: 'national', // Default for news-reported achievements
            externalLinks: [{
              url: article.url,
              title: article.title,
              source: 'news'
            }],
            source: 'news',
            sourceUrl: article.url,
            confidence: this.calculateConfidence('news'),
            sourceAttribution: {
              source: 'News Article',
              url: article.url,
              fetchedAt: new Date(),
              dataPoint: `Achievement from news`,
              credibilityScore: this.confidenceWeights.news
            },
            rawData: {
              originalData: article,
              extractedAt: new Date()
            }
          });
        }
      });
    }

    // Deduplicate and resolve conflicts in achievements
    return this.deduplicateAchievements(achievements);
  }

  /**
   * Extract achievement title from news article
   */
  private extractAchievementTitleFromNews(article: any): string {
    const titlePatterns = [
      /wins?\s+([^,.\n]+(?:award|prize|recognition|honor))/i,
      /receives?\s+([^,.\n]+(?:award|prize|recognition|honor))/i,
      /awarded\s+([^,.\n]+)/i,
      /honored\s+with\s+([^,.\n]+)/i
    ];
    
    const content = `${article.title} ${article.content}`;
    
    for (const pattern of titlePatterns) {
      const match = content.match(pattern);
      if (match && match[1]) {
        return match[1].trim();
      }
    }
    
    return article.title;
  }

  /**
   * Extract organization from news article
   */
  private extractOrganizationFromNews(article: any): string {
    const orgPatterns = [
      /from\s+([A-Z][a-zA-Z\s&]+(?:Foundation|Institute|Association|Society|Organization))/,
      /by\s+([A-Z][a-zA-Z\s&]+(?:Foundation|Institute|Association|Society|Organization))/,
      /([A-Z][a-zA-Z\s&]+(?:Foundation|Institute|Association|Society|Organization))\s+announced/
    ];
    
    const content = `${article.title} ${article.content}`;
    
    for (const pattern of orgPatterns) {
      const match = content.match(pattern);
      if (match && match[1]) {
        return match[1].trim();
      }
    }
    
    return 'Organization mentioned in news';
  }

  /**
   * Deduplicate achievements and resolve conflicts
   * Requirements: 10.2, 10.3
   */
  private deduplicateAchievements(achievements: any[]): any[] {
    const achievementGroups = new Map<string, any[]>();
    
    // Group by normalized title
    achievements.forEach(achievement => {
      const normalizedTitle = achievement.title.toLowerCase()
        .replace(/[^a-z0-9\s]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      
      if (!achievementGroups.has(normalizedTitle)) {
        achievementGroups.set(normalizedTitle, []);
      }
      achievementGroups.get(normalizedTitle)!.push(achievement);
    });
    
    const deduplicatedAchievements: any[] = [];
    
    for (const [title, groupAchievements] of achievementGroups.entries()) {
      if (groupAchievements.length === 1) {
        deduplicatedAchievements.push(groupAchievements[0]);
      } else {
        const resolvedAchievement = this.resolveAchievementConflicts(groupAchievements);
        deduplicatedAchievements.push(resolvedAchievement);
      }
    }
    
    return deduplicatedAchievements.sort((a, b) => {
      const dateA = a.date || new Date(0);
      const dateB = b.date || new Date(0);
      return dateB.getTime() - dateA.getTime(); // Most recent first
    });
  }

  /**
   * Resolve conflicts in achievement data from multiple sources
   */
  private resolveAchievementConflicts(conflictingAchievements: any[]): any {
    const sortedAchievements = conflictingAchievements.sort((a, b) => b.confidence - a.confidence);
    const primaryAchievement = sortedAchievements[0];
    
    // Merge external links from all sources
    const allExternalLinks = conflictingAchievements
      .flatMap(a => a.externalLinks || [])
      .filter((link, index, self) => 
        index === self.findIndex(l => l.url === link.url)
      );
    
    return {
      ...primaryAchievement,
      externalLinks: allExternalLinks,
      sources: conflictingAchievements.map(a => a.source),
      sourceAttributions: conflictingAchievements.map(a => a.sourceAttribution),
      confidence: this.calculateCombinedConfidence(conflictingAchievements),
      conflictResolution: {
        hasConflicts: conflictingAchievements.length > 1,
        alternativeVersions: sortedAchievements.slice(1).map(a => ({
          source: a.source,
          title: a.title,
          date: a.date,
          organization: a.organization,
          confidence: a.confidence
        })),
        resolutionMethod: 'highest_confidence_with_merge',
        resolvedAt: new Date()
      }
    };
  }

  /**
   * Create data source tracking entries
   */
  private createDataSources(rawData: RawPersonData): any[] {
    const sources: any[] = [];
    
    if (rawData.wikipedia) {
      sources.push({
        source: 'wikipedia',
        url: rawData.wikipedia.fullUrl,
        fetchedAt: new Date(),
        confidence: this.calculateConfidence('wikipedia'),
        lastUpdated: new Date(rawData.wikipedia.lastModified)
      });
    }

    if (rawData.linkedin) {
      sources.push({
        source: 'linkedin',
        url: rawData.linkedin.profile.publicProfileUrl,
        fetchedAt: new Date(),
        confidence: this.calculateConfidence('linkedin')
      });
    }

    if (rawData.academic) {
      sources.push({
        source: 'academic',
        fetchedAt: new Date(),
        confidence: this.calculateConfidence('academic'),
        lastUpdated: rawData.academic.lastUpdated
      });
    }

    if (rawData.news && rawData.news.length > 0) {
      sources.push({
        source: 'news',
        fetchedAt: new Date(),
        confidence: this.calculateConfidence('news')
      });
    }

    return sources;
  }

  /**
   * Calculate data quality metrics
   */
  private calculateDataQuality(processedData: any): any {
    const requiredFields = ['fullName', 'occupation'];
    const optionalFields = ['birthDate', 'birthPlace', 'nationality', 'currentRole', 'biography'];
    const allFields = [...requiredFields, ...optionalFields];
    
    // Calculate completeness
    const filledFields = allFields.filter(field => 
      processedData.biographical[field] !== undefined && 
      processedData.biographical[field] !== null &&
      processedData.biographical[field] !== ''
    ).length;
    
    const completeness = Math.round((filledFields / allFields.length) * 100);
    
    // Calculate accuracy based on source confidence
    const sourceConfidences = processedData.dataSources.map((s: any) => s.confidence);
    const accuracy = sourceConfidences.length > 0 
      ? Math.round((sourceConfidences.reduce((sum: number, conf: number) => sum + conf, 0) / sourceConfidences.length) * 100)
      : 0;
    
    return {
      completeness,
      accuracy,
      freshness: new Date(),
      sourceCount: processedData.dataSources.length
    };
  }

  /**
   * Process and structure raw data into PersonProfile format
   * Requirements: 10.1, 10.2, 10.3, 10.4
   */
  async processAndStructure(rawData: RawPersonData): Promise<Partial<IPersonProfile>> {
    logger.info('Processing and structuring raw person data');
    
    try {
      // Extract and resolve biographical information
      const biographical = this.extractBiographicalInfo(rawData);
      
      // Extract education history
      const education = this.extractEducationInfo(rawData);
      
      // Extract career milestones
      const career = this.extractCareerInfo(rawData);
      
      // Extract achievements
      const achievements = this.extractAchievements(rawData);
      
      // Create data source tracking
      const dataSources = this.createDataSources(rawData);
      
      // Generate comprehensive timeline from all data sources with deduplication
      const timeline = this.generateTimeline(education, career, achievements);
      
      // Create structured person profile
      const processedData = {
        biographical,
        education,
        career,
        achievements,
        dataSources,
        timeline
      };
      
      // Calculate data quality metrics
      const dataQuality = this.calculateDataQuality(processedData);
      
      // Generate search keywords and metadata
      const searchKeywords = this.generateSearchKeywords(processedData);
      const personId = this.generatePersonId(biographical.fullName);
      const slug = this.generateSlug(biographical.fullName);
      
      const structuredProfile: Partial<IPersonProfile> = {
        personId,
        slug,
        biographical,
        education,
        career,
        achievements,
        dataSources,
        dataQuality,
        searchKeywords,
        popularityScore: this.calculatePopularityScore(rawData),
        viewCount: 0,
        cacheExpiry: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24 hours
        lastFetched: new Date(),
        isActive: true,
        isPublic: true
      };
      
      logger.info(`Successfully processed and structured data for: ${biographical.fullName}`);
      return structuredProfile;
      
    } catch (error) {
      logger.error('Error processing and structuring raw data:', undefined, error);
      throw new Error(`Data processing failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Generate timeline from multiple data sources with deduplication and conflict resolution
   * Requirements: 10.1, 10.2, 10.3, 10.4
   */
  private generateTimeline(education: any[], career: any[], achievements: any[]): any[] {
    const timelineEvents: any[] = [];
    
    // Add education events with enhanced source attribution
    education.forEach(edu => {
      if (edu.startYear) {
        timelineEvents.push({
          date: new Date(edu.startYear, 0),
          type: 'education',
          title: `Started ${edu.degree || 'studies'} at ${edu.institution}`,
          description: edu.description,
          source: edu.source,
          confidence: edu.confidence,
          sourceAttribution: {
            source: edu.source,
            url: edu.sourceUrl,
            fetchedAt: new Date(),
            dataPoint: `Education start: ${edu.institution}`
          },
          metadata: {
            institution: edu.institution,
            degree: edu.degree,
            major: edu.major
          }
        });
      }
      
      if (edu.endYear && edu.endYear !== edu.startYear) {
        timelineEvents.push({
          date: new Date(edu.endYear, 11),
          type: 'education',
          title: `Completed ${edu.degree || 'studies'} at ${edu.institution}`,
          description: edu.description,
          source: edu.source,
          confidence: edu.confidence,
          sourceAttribution: {
            source: edu.source,
            url: edu.sourceUrl,
            fetchedAt: new Date(),
            dataPoint: `Education completion: ${edu.institution}`
          },
          metadata: {
            institution: edu.institution,
            degree: edu.degree,
            major: edu.major
          }
        });
      }
    });
    
    // Add career events with enhanced source attribution
    career.forEach(job => {
      if (job.startDate) {
        timelineEvents.push({
          date: job.startDate,
          type: 'career',
          title: `Started as ${job.title} at ${job.company}`,
          description: job.description,
          source: job.source,
          confidence: job.confidence,
          sourceAttribution: {
            source: job.source,
            url: job.sourceUrl,
            fetchedAt: new Date(),
            dataPoint: `Career start: ${job.title} at ${job.company}`
          },
          metadata: {
            company: job.company,
            title: job.title,
            location: job.location,
            isCurrent: job.isCurrent
          }
        });
      }
      
      if (job.endDate) {
        timelineEvents.push({
          date: job.endDate,
          type: 'career',
          title: `Left position as ${job.title} at ${job.company}`,
          description: job.description,
          source: job.source,
          confidence: job.confidence,
          sourceAttribution: {
            source: job.source,
            url: job.sourceUrl,
            fetchedAt: new Date(),
            dataPoint: `Career end: ${job.title} at ${job.company}`
          },
          metadata: {
            company: job.company,
            title: job.title,
            location: job.location
          }
        });
      }
    });
    
    // Add achievement events with enhanced source attribution
    achievements.forEach(achievement => {
      if (achievement.date) {
        timelineEvents.push({
          date: achievement.date,
          type: 'achievement',
          title: achievement.title,
          description: achievement.description,
          source: achievement.source,
          confidence: achievement.confidence,
          sourceAttribution: {
            source: achievement.source,
            url: achievement.sourceUrl,
            fetchedAt: new Date(),
            dataPoint: `Achievement: ${achievement.title}`
          },
          metadata: {
            type: achievement.type,
            organization: achievement.organization,
            significance: achievement.significance,
            externalLinks: achievement.externalLinks
          }
        });
      }
    });
    
    // Deduplicate similar events and resolve conflicts
    const deduplicatedEvents = this.deduplicateTimelineEvents(timelineEvents);
    
    // Sort timeline by date and add sequence numbers
    const sortedEvents = deduplicatedEvents.sort((a, b) => a.date.getTime() - b.date.getTime());
    
    return sortedEvents.map((event, index) => ({
      ...event,
      sequenceNumber: index + 1,
      id: `timeline_${event.type}_${index + 1}_${Date.now()}`
    }));
  }

  /**
   * Deduplicate timeline events and resolve conflicts
   * Requirements: 10.2, 10.3
   */
  private deduplicateTimelineEvents(events: any[]): any[] {
    const eventGroups = new Map<string, any[]>();
    
    // Group similar events by a composite key
    events.forEach(event => {
      const key = this.generateEventKey(event);
      if (!eventGroups.has(key)) {
        eventGroups.set(key, []);
      }
      eventGroups.get(key)!.push(event);
    });
    
    const deduplicatedEvents: any[] = [];
    
    // Process each group to resolve conflicts
    for (const [key, groupEvents] of eventGroups.entries()) {
      if (groupEvents.length === 1) {
        // No conflicts, add as-is
        deduplicatedEvents.push(groupEvents[0]);
      } else {
        // Resolve conflicts between multiple sources
        const resolvedEvent = this.resolveTimelineEventConflicts(groupEvents);
        deduplicatedEvents.push(resolvedEvent);
      }
    }
    
    return deduplicatedEvents;
  }

  /**
   * Generate a key for grouping similar timeline events
   */
  private generateEventKey(event: any): string {
    const dateKey = event.date.toISOString().substring(0, 10); // YYYY-MM-DD
    const typeKey = event.type;
    
    // Create a normalized title for comparison
    const titleKey = event.title
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    
    return `${dateKey}_${typeKey}_${titleKey}`;
  }

  /**
   * Resolve conflicts between multiple timeline events
   * Requirements: 10.2, 10.3
   */
  private resolveTimelineEventConflicts(conflictingEvents: any[]): any {
    // Sort by confidence score (highest first)
    const sortedEvents = conflictingEvents.sort((a, b) => b.confidence - a.confidence);
    const primaryEvent = sortedEvents[0];
    
    // Calculate combined confidence with corroboration bonus
    const avgConfidence = conflictingEvents.reduce((sum, e) => sum + e.confidence, 0) / conflictingEvents.length;
    const corroborationBonus = conflictingEvents.length > 1 ? 0.1 * (conflictingEvents.length - 1) : 0;
    const finalConfidence = Math.min(avgConfidence + corroborationBonus, 0.99);
    
    // Collect all sources
    const allSources = conflictingEvents.map(e => e.source);
    const allSourceAttributions = conflictingEvents.map(e => e.sourceAttribution);
    
    // Merge descriptions (take the longest one)
    const bestDescription = conflictingEvents
      .filter(e => e.description)
      .sort((a, b) => (b.description?.length || 0) - (a.description?.length || 0))[0]?.description || primaryEvent.description;
    
    // Create conflict information for transparency
    const conflicts = sortedEvents.slice(1).map(event => ({
      source: event.source,
      title: event.title,
      description: event.description,
      confidence: event.confidence,
      sourceAttribution: event.sourceAttribution
    }));
    
    return {
      ...primaryEvent,
      confidence: finalConfidence,
      description: bestDescription,
      sources: allSources,
      sourceAttributions: allSourceAttributions,
      conflictResolution: {
        hasConflicts: conflicts.length > 0,
        primarySource: primaryEvent.source,
        alternativeVersions: conflicts,
        resolutionMethod: 'highest_confidence_with_corroboration',
        resolvedAt: new Date()
      },
      metadata: {
        ...primaryEvent.metadata,
        sourceCount: conflictingEvents.length,
        corroborationBonus: corroborationBonus
      }
    };
  }

  /**
   * Generate search keywords from processed data
   */
  private generateSearchKeywords(processedData: any): string[] {
    const keywords = new Set<string>();
    
    // Add name variations
    if (processedData.biographical.fullName) {
      keywords.add(processedData.biographical.fullName.toLowerCase());
      
      // Split full name into parts
      const nameParts = processedData.biographical.fullName.toLowerCase().split(' ');
      nameParts.forEach((part: string) => keywords.add(part));
    }
    
    // Add occupation and role
    if (processedData.biographical.occupation) {
      keywords.add(processedData.biographical.occupation.toLowerCase());
    }
    if (processedData.biographical.currentRole) {
      keywords.add(processedData.biographical.currentRole.toLowerCase());
    }
    
    // Add company names
    processedData.career.forEach((job: any) => {
      keywords.add(job.company.toLowerCase());
      keywords.add(job.title.toLowerCase());
    });
    
    // Add education institutions
    processedData.education.forEach((edu: any) => {
      keywords.add(edu.institution.toLowerCase());
      if (edu.degree) keywords.add(edu.degree.toLowerCase());
    });
    
    // Add nationality and location
    if (processedData.biographical.nationality) {
      keywords.add(processedData.biographical.nationality.toLowerCase());
    }
    
    return Array.from(keywords);
  }

  /**
   * Generate unique person ID
   */
  private generatePersonId(fullName: string): string {
    const timestamp = Date.now();
    const nameHash = fullName.toLowerCase().replace(/[^a-z0-9]/g, '');
    return `person_${nameHash}_${timestamp}`;
  }

  /**
   * Generate URL-friendly slug
   */
  private generateSlug(fullName: string): string {
    return fullName
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .trim();
  }

  /**
   * Calculate popularity score based on data richness and source quality
   */
  private calculatePopularityScore(rawData: RawPersonData): number {
    let score = 0;
    
    // Base score for having data
    if (rawData.wikipedia) score += 30;
    if (rawData.linkedin) score += 25;
    if (rawData.academic) score += 20;
    if (rawData.news && rawData.news.length > 0) score += 15;
    
    // Bonus for academic citations
    if (rawData.academic?.totalCitations) {
      score += Math.min(rawData.academic.totalCitations / 100, 10); // Max 10 points
    }
    
    // Bonus for LinkedIn connections (if available)
    if (rawData.linkedin?.connections) {
      score += Math.min(rawData.linkedin.connections / 1000, 5); // Max 5 points
    }
    
    return Math.min(score, 100); // Cap at 100
  }

  /**
   * Refresh person data for cache updates (for background refresh system)
   * Requirements: 6.3, 7.4
   */
  async refreshPersonData(personId: string, personName: string, incrementalFields?: string[]): Promise<Partial<IPersonProfile>> {
    logger.info(`Refreshing person data for: ${personName} (ID: ${personId})${incrementalFields ? ` - fields: ${incrementalFields.join(', ')}` : ''}`);
    
    try {
      if (incrementalFields && incrementalFields.length > 0) {
        // Perform incremental update for specific fields
        return await this.performIncrementalUpdate(personId, personName, incrementalFields);
      } else {
        // Perform full data refresh
        return await this.performFullRefresh(personName);
      }
    } catch (error) {
      logger.error(`Error refreshing person data for ${personName}:`, undefined, error);
      throw new Error(`Data refresh failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Perform full data refresh
   * Requirements: 6.3
   */
  private async performFullRefresh(personName: string): Promise<Partial<IPersonProfile>> {
    // Fetch fresh data from all sources
    const rawData = await this.fetchPersonData(personName);
    
    // Process and structure the fresh data
    const processedData = await this.processAndStructure(rawData);
    
    // Update cache-related fields
    processedData.lastFetched = new Date();
    processedData.cacheExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours
    
    logger.info(`Successfully performed full refresh for: ${personName}`);
    return processedData;
  }

  /**
   * Perform incremental update for specific fields to avoid full re-fetching
   * Requirements: 6.3, 7.4
   */
  private async performIncrementalUpdate(personId: string, personName: string, fields: string[]): Promise<Partial<IPersonProfile>> {
    logger.info(`Performing incremental update for ${personName} - fields: ${fields.join(', ')}`);
    
    const updateData: Partial<IPersonProfile> = {
      lastFetched: new Date()
    };

    try {
      // Determine which sources to fetch based on requested fields
      const sourcesToFetch = this.determineSourcesForFields(fields);
      
      // Fetch only from required sources
      const rawData = await this.fetchSelectiveSources(personName, sourcesToFetch);
      
      // Process only the requested fields
      for (const field of fields) {
        const fieldData = await this.processSpecificField(field, rawData);
        if (fieldData !== null && fieldData !== undefined) {
          (updateData as any)[field] = fieldData;
        }
      }

      // Update cache expiry only if we successfully updated some fields
      if (Object.keys(updateData).length > 1) { // More than just lastFetched
        updateData.cacheExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours
      }

      logger.info(`Successfully performed incremental update for ${personName} - updated ${Object.keys(updateData).length - 1} fields`);
      return updateData;
      
    } catch (error) {
      logger.error(`Error in incremental update for ${personName}:`, undefined, error);
      // Fall back to updating just the timestamp
      return {
        lastFetched: new Date()
      };
    }
  }

  /**
   * Determine which sources need to be fetched for specific fields
   */
  private determineSourcesForFields(fields: string[]): string[] {
    const sourceMapping: Record<string, string[]> = {
      'biographical': ['wikipedia'],
      'education': ['linkedin', 'academic'],
      'career': ['linkedin', 'news'],
      'achievements': ['academic', 'news', 'linkedin'],
      'timeline': ['wikipedia', 'linkedin', 'academic', 'news']
    };

    const requiredSources = new Set<string>();
    
    for (const field of fields) {
      const sources = sourceMapping[field] || ['wikipedia', 'linkedin', 'academic', 'news'];
      sources.forEach(source => requiredSources.add(source));
    }

    return Array.from(requiredSources);
  }

  /**
   * Fetch data from selective sources only
   */
  private async fetchSelectiveSources(personName: string, sources: string[]): Promise<RawPersonData> {
    logger.info(`Fetching selective sources for ${personName}: ${sources.join(', ')}`);
    
    const fetchPromises: Promise<any>[] = [];
    const rawData: RawPersonData = {};

    // Create fetch promises only for required sources
    if (sources.includes('wikipedia')) {
      fetchPromises.push(
        this.fetchWithTimeout('wikipedia', () => wikipediaService.getBiographicalData(personName))
          .then(data => { if (data) rawData.wikipedia = data; })
      );
    }

    if (sources.includes('linkedin')) {
      fetchPromises.push(
        this.fetchWithTimeout('linkedin', () => linkedInService.getProfessionalDataByName(personName))
          .then(data => { if (data) rawData.linkedin = data; })
      );
    }

    if (sources.includes('academic')) {
      fetchPromises.push(
        this.fetchWithTimeout('academic', () => academicService.getAcademicProfile(personName))
          .then(data => { if (data) rawData.academic = data; })
      );
    }

    if (sources.includes('news')) {
      fetchPromises.push(
        this.fetchWithTimeout('news', () => this.webScrapingService.scrapeNewsAboutPerson(personName))
          .then(data => { if (data) rawData.news = data; })
      );
    }

    // Execute selective fetches
    await Promise.allSettled(fetchPromises);
    
    logger.info(`Selective fetch completed for ${personName} - sources: ${Object.keys(rawData).join(', ')}`);
    return rawData;
  }

  /**
   * Process a specific field from raw data
   */
  private async processSpecificField(field: string, rawData: RawPersonData): Promise<any> {
    try {
      switch (field) {
        case 'biographical':
          return this.extractBiographicalInfo(rawData);
        
        case 'education':
          return this.extractEducationInfo(rawData);
        
        case 'career':
          return this.extractCareerInfo(rawData);
        
        case 'achievements':
          return this.extractAchievements(rawData);
        
        case 'timeline':
          // For timeline, we need to process all data and generate timeline
          const edu = this.extractEducationInfo(rawData);
          const career = this.extractCareerInfo(rawData);
          const achievements = this.extractAchievements(rawData);
          return this.generateTimeline(edu, career, achievements);
        
        default:
          logger.warn(`Unknown field for incremental update: ${field}`);
          return null;
      }
    } catch (error) {
      logger.error(`Error processing field ${field}:`, undefined, error);
      return null;
    }
  }

  /**
   * Get aggregation statistics for monitoring
   */
  getAggregationStats(): {
    confidenceWeights: ConfidenceConfig;
    maxConcurrentRequests: number;
    requestTimeout: number;
  } {
    return {
      confidenceWeights: { ...this.confidenceWeights },
      maxConcurrentRequests: this.maxConcurrentRequests,
      requestTimeout: this.requestTimeout
    };
  }

  /**
   * Update confidence weights for different sources
   */
  updateConfidenceWeights(newWeights: Partial<ConfidenceConfig>): void {
    this.confidenceWeights = { ...this.confidenceWeights, ...newWeights };
    logger.info(`Updated confidence weights: ${JSON.stringify(this.confidenceWeights)}`);
  }
}

// Export singleton instance
export const dataAggregator = new DataAggregator();