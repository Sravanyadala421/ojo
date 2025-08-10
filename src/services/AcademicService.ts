import axios from 'axios';
import logger from '../utils/logger';
import {
  AcademicProfile,
  AcademicSearchResult,
  EducationRecord,
  Publication,
  GoogleScholarProfile,
  CrossRefWork,
  SemanticScholarAuthor,
  SemanticScholarPaper,
  UniversityProfile,
  AcademicApiError,
  AcademicSearchOptions
} from '../types/academic';

export class AcademicService {
  private readonly requestDelay = 1000; // 1 second between requests to respect rate limits
  private lastRequestTime = 0;
  private readonly semanticScholarBaseUrl = 'https://api.semanticscholar.org/graph/v1';
  private readonly crossRefBaseUrl = 'https://api.crossref.org/works';
  private readonly userAgent = 'KnowIt-App/1.0 (https://github.com/knowit-app)';

  constructor() {
    // Initialize HTTP clients with proper headers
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
   * Search for academic publications using Semantic Scholar API
   */
  async searchSemanticScholar(
    authorName: string, 
    options: AcademicSearchOptions = {}
  ): Promise<AcademicSearchResult[]> {
    try {
      await this.enforceRateLimit();
      
      const searchUrl = `${this.semanticScholarBaseUrl}/author/search`;
      const params = {
        query: authorName,
        limit: options.maxResults || 10
      };

      logger.info(`Searching Semantic Scholar for author: ${authorName}`);
      
      const response = await axios.get<{data: Array<{authorId: string; name: string}>}>(searchUrl, {
        params,
        headers: {
          'User-Agent': this.userAgent,
          'Accept': 'application/json'
        },
        timeout: 10000
      });

      if (!response.data || !response.data.data) {
        return [];
      }

      const results: AcademicSearchResult[] = [];
      
      for (const author of response.data.data) {
        // Get author details with papers
        const authorDetails = await this.getSemanticScholarAuthor(author.authorId);
        if (authorDetails) {
          // Convert papers to search results
          for (const paper of authorDetails.papers.slice(0, options.maxResults || 5)) {
            results.push({
              id: paper.paperId,
              title: paper.title,
              authors: paper.authors.map(a => a.name),
              year: paper.year,
              venue: paper.venue || 'Unknown',
              citationCount: paper.citationCount,
              url: paper.url,
              snippet: paper.abstract?.substring(0, 200) || '',
              source: 'semantic_scholar'
            });
          }
        }
      }

      logger.info(`Found ${results.length} Semantic Scholar results for: ${authorName}`);
      return results;
      
    } catch (error) {
      logger.error('Error searching Semantic Scholar:', undefined, error);
      return [];
    }
  }

  /**
   * Get detailed author information from Semantic Scholar
   */
  private async getSemanticScholarAuthor(authorId: string): Promise<SemanticScholarAuthor | null> {
    try {
      await this.enforceRateLimit();
      
      const authorUrl = `${this.semanticScholarBaseUrl}/author/${authorId}`;
      const params = {
        fields: 'name,affiliations,paperCount,citationCount,hIndex,papers.title,papers.authors,papers.year,papers.venue,papers.citationCount,papers.url,papers.abstract'
      };

      const response = await axios.get<SemanticScholarAuthor>(authorUrl, {
        params,
        headers: {
          'User-Agent': this.userAgent,
          'Accept': 'application/json'
        },
        timeout: 10000
      });

      return response.data;
      
    } catch (error) {
      logger.error(`Error fetching Semantic Scholar author ${authorId}:`, undefined, error);
      return null;
    }
  }

  /**
   * Search CrossRef for publications
   */
  async searchCrossRef(
    authorName: string, 
    options: AcademicSearchOptions = {}
  ): Promise<AcademicSearchResult[]> {
    try {
      await this.enforceRateLimit();
      
      const params = {
        query: authorName,
        rows: options.maxResults || 10,
        sort: options.sortBy === 'year' ? 'published' : 'relevance'
      };

      logger.info(`Searching CrossRef for: ${authorName}`);
      
      const response = await axios.get<{message: {items: CrossRefWork[]}}>(this.crossRefBaseUrl, {
        params,
        headers: {
          'User-Agent': this.userAgent,
          'Accept': 'application/json'
        },
        timeout: 10000
      });

      if (!response.data || !response.data.message || !response.data.message.items) {
        return [];
      }

      const results: AcademicSearchResult[] = response.data.message.items.map((work: CrossRefWork) => {
        const authors = work.author?.map(a => `${a.given} ${a.family}`) || [];
        const year = work['published-print']?.['date-parts']?.[0]?.[0] || 
                    work['published-online']?.['date-parts']?.[0]?.[0] || 0;
        
        return {
          id: work.DOI,
          title: Array.isArray(work.title) ? work.title[0] || 'Untitled' : work.title || 'Untitled',
          authors,
          year,
          venue: Array.isArray(work['container-title']) ? work['container-title'][0] || 'Unknown' : work['container-title']?.[0] || 'Unknown',
          citationCount: work['is-referenced-by-count'] || 0,
          url: work.URL,
          snippet: work.abstract?.substring(0, 200) || '',
          source: 'crossref' as const
        };
      });

      logger.info(`Found ${results.length} CrossRef results for: ${authorName}`);
      return results;
      
    } catch (error) {
      logger.error('Error searching CrossRef:', undefined, error);
      return [];
    }
  }

  /**
   * Extract education history from academic profiles and publications
   */
  async extractEducationHistory(
    personName: string,
    academicResults: AcademicSearchResult[]
  ): Promise<EducationRecord[]> {
    const educationRecords: EducationRecord[] = [];
    const institutionPatterns = [
      /University of ([^,\n]+)/gi,
      /([^,\n]+ University)/gi,
      /([^,\n]+ Institute of Technology)/gi,
      /([^,\n]+ College)/gi
    ];

    try {
      // Extract institutions from author affiliations in publications
      const institutions = new Set<string>();
      
      for (const result of academicResults) {
        // Look for institutional affiliations in the snippet or venue
        const text = `${result.snippet} ${result.venue}`;
        
        for (const pattern of institutionPatterns) {
          const matches = text.matchAll(pattern);
          for (const match of matches) {
            if (match[1]) {
              institutions.add(match[1].trim());
            }
          }
        }
      }

      // Convert institutions to education records with confidence scoring
      for (const institution of institutions) {
        // Calculate confidence based on frequency and source quality
        const mentionCount = academicResults.filter(r => 
          r.snippet.includes(institution) || r.venue.includes(institution)
        ).length;
        
        const confidence = Math.min(0.3 + (mentionCount * 0.1), 0.8); // Base confidence for inferred education
        
        educationRecords.push({
          institution,
          degree: undefined, // Cannot reliably infer degree type
          field: this.inferFieldFromPublications(academicResults),
          startYear: undefined,
          endYear: undefined,
          location: undefined,
          achievements: [],
          verified: false,
          confidence,
          source: 'academic_publications'
        });
      }

      logger.info(`Extracted ${educationRecords.length} education records for: ${personName}`);
      return educationRecords;
      
    } catch (error) {
      logger.error('Error extracting education history:', undefined, error);
      return [];
    }
  }

  /**
   * Infer research field from publications
   */
  private inferFieldFromPublications(results: AcademicSearchResult[]): string | undefined {
    const fieldKeywords = {
      'Computer Science': ['algorithm', 'machine learning', 'artificial intelligence', 'software', 'computing'],
      'Physics': ['quantum', 'particle', 'relativity', 'physics', 'theoretical'],
      'Biology': ['gene', 'protein', 'cell', 'molecular', 'biology', 'biomedical'],
      'Chemistry': ['chemical', 'molecule', 'synthesis', 'chemistry', 'catalysis'],
      'Mathematics': ['theorem', 'proof', 'mathematical', 'algebra', 'geometry'],
      'Medicine': ['clinical', 'patient', 'medical', 'treatment', 'diagnosis'],
      'Engineering': ['engineering', 'design', 'system', 'optimization', 'control']
    };

    const fieldScores: { [key: string]: number } = {};
    
    for (const result of results) {
      const text = `${result.title} ${result.snippet} ${result.venue}`.toLowerCase();
      
      for (const [field, keywords] of Object.entries(fieldKeywords)) {
        const score = keywords.reduce((acc, keyword) => {
          return acc + (text.includes(keyword) ? 1 : 0);
        }, 0);
        
        fieldScores[field] = (fieldScores[field] || 0) + score;
      }
    }

    // Return field with highest score
    const entries = Object.entries(fieldScores);
    if (entries.length === 0) return undefined;
    
    const topField = entries.reduce((a, b) => 
      (fieldScores[a[0]] || 0) > (fieldScores[b[0]] || 0) ? a : b
    );

    return topField && (fieldScores[topField[0]] || 0) > 0 ? topField[0] : undefined;
  }

  /**
   * Convert academic search results to publications
   */
  convertToPublications(results: AcademicSearchResult[]): Publication[] {
    return results.map(result => ({
      title: result.title,
      authors: result.authors,
      year: result.year,
      venue: result.venue,
      type: this.inferPublicationType(result.venue, result.title),
      citationCount: result.citationCount,
      url: result.url,
      abstract: result.snippet,
      confidence: this.calculatePublicationConfidence(result),
      source: result.source
    }));
  }

  /**
   * Infer publication type from venue and title
   */
  private inferPublicationType(venue: string, title: string): Publication['type'] {
    const venueText = venue.toLowerCase();
    const titleText = title.toLowerCase();
    
    if (venueText.includes('journal') || venueText.includes('transactions')) {
      return 'journal';
    } else if (venueText.includes('conference') || venueText.includes('proceedings')) {
      return 'conference';
    } else if (titleText.includes('patent') || venueText.includes('patent')) {
      return 'patent';
    } else if (titleText.includes('thesis') || titleText.includes('dissertation')) {
      return 'thesis';
    } else if (venueText.includes('book') || titleText.includes('book')) {
      return 'book';
    }
    
    return 'other';
  }

  /**
   * Calculate confidence score for a publication
   */
  private calculatePublicationConfidence(result: AcademicSearchResult): number {
    let confidence = 0.5; // Base confidence
    
    // Boost confidence based on source reliability
    switch (result.source) {
      case 'semantic_scholar':
        confidence += 0.2;
        break;
      case 'crossref':
        confidence += 0.25;
        break;
      case 'google_scholar':
        confidence += 0.15;
        break;
      default:
        confidence += 0.1;
    }
    
    // Boost confidence based on citation count
    if (result.citationCount > 100) {
      confidence += 0.15;
    } else if (result.citationCount > 10) {
      confidence += 0.1;
    } else if (result.citationCount > 0) {
      confidence += 0.05;
    }
    
    // Boost confidence for recent publications
    const currentYear = new Date().getFullYear();
    if (result.year >= currentYear - 5) {
      confidence += 0.05;
    }
    
    return Math.min(confidence, 0.95); // Cap at 95%
  }

  /**
   * Get comprehensive academic profile for a person
   */
  async getAcademicProfile(personName: string): Promise<AcademicProfile | null> {
    try {
      logger.info(`Fetching academic profile for: ${personName}`);
      
      // Search multiple academic databases
      const [semanticResults, crossRefResults] = await Promise.all([
        this.searchSemanticScholar(personName, { maxResults: 20 }),
        this.searchCrossRef(personName, { maxResults: 20 })
      ]);

      // Combine and deduplicate results
      const allResults = [...semanticResults, ...crossRefResults];
      const uniqueResults = this.deduplicateResults(allResults);
      
      if (uniqueResults.length === 0) {
        logger.warn(`No academic publications found for: ${personName}`);
        return null;
      }

      // Extract education history
      const educationHistory = await this.extractEducationHistory(personName, uniqueResults);
      
      // Convert to publications
      const publications = this.convertToPublications(uniqueResults);
      
      // Extract research interests from publications
      const researchInterests = this.extractResearchInterests(publications);
      
      // Calculate academic metrics
      const totalCitations = publications.reduce((sum, pub) => sum + (pub.citationCount || 0), 0);
      const hIndex = this.calculateHIndex(publications);
      
      // Extract affiliations
      const affiliations = this.extractAffiliations(uniqueResults);

      const profile: AcademicProfile = {
        personName,
        affiliations,
        educationHistory,
        publications: publications.slice(0, 50), // Limit to top 50 publications
        researchInterests,
        hIndex,
        totalCitations,
        verified: publications.length > 0,
        lastUpdated: new Date(),
        sources: [...new Set(uniqueResults.map(r => r.source))]
      };

      logger.info(`Successfully created academic profile for: ${personName} with ${publications.length} publications`);
      return profile;
      
    } catch (error) {
      logger.error(`Error creating academic profile for ${personName}:`, undefined, error);
      throw error;
    }
  }

  /**
   * Deduplicate search results based on title similarity
   */
  private deduplicateResults(results: AcademicSearchResult[]): AcademicSearchResult[] {
    const unique: AcademicSearchResult[] = [];
    const seenTitles = new Set<string>();
    
    for (const result of results) {
      const normalizedTitle = result.title.toLowerCase().replace(/[^\w\s]/g, '').trim();
      
      if (!seenTitles.has(normalizedTitle)) {
        seenTitles.add(normalizedTitle);
        unique.push(result);
      }
    }
    
    return unique;
  }

  /**
   * Extract research interests from publications
   */
  private extractResearchInterests(publications: Publication[]): string[] {
    const interests = new Set<string>();
    const keywordPatterns = [
      /\b(machine learning|artificial intelligence|deep learning|neural networks)\b/gi,
      /\b(quantum computing|quantum mechanics|quantum physics)\b/gi,
      /\b(bioinformatics|computational biology|genomics)\b/gi,
      /\b(computer vision|image processing|pattern recognition)\b/gi,
      /\b(natural language processing|nlp|text mining)\b/gi,
      /\b(robotics|autonomous systems|control systems)\b/gi,
      /\b(cryptography|security|privacy)\b/gi,
      /\b(algorithms|optimization|complexity theory)\b/gi
    ];

    for (const pub of publications) {
      const text = `${pub.title} ${pub.abstract || ''}`.toLowerCase();
      
      for (const pattern of keywordPatterns) {
        const matches = text.match(pattern);
        if (matches) {
          matches.forEach(match => interests.add(match.toLowerCase()));
        }
      }
    }

    return Array.from(interests).slice(0, 10); // Limit to top 10 interests
  }

  /**
   * Calculate H-index from publications
   */
  private calculateHIndex(publications: Publication[]): number {
    const citations = publications
      .map(p => p.citationCount || 0)
      .sort((a, b) => b - a);
    
    let hIndex = 0;
    for (let i = 0; i < citations.length; i++) {
      const citation = citations[i];
      if (citation !== undefined && citation >= i + 1) {
        hIndex = i + 1;
      } else {
        break;
      }
    }
    
    return hIndex;
  }

  /**
   * Extract affiliations from search results
   */
  private extractAffiliations(results: AcademicSearchResult[]): string[] {
    const affiliations = new Set<string>();
    const affiliationPatterns = [
      /University of ([^,\n]+)/gi,
      /([^,\n]+ University)/gi,
      /([^,\n]+ Institute)/gi,
      /([^,\n]+ Laboratory)/gi,
      /([^,\n]+ Research Center)/gi
    ];

    for (const result of results) {
      const text = `${result.snippet} ${result.venue}`;
      
      for (const pattern of affiliationPatterns) {
        const matches = text.matchAll(pattern);
        for (const match of matches) {
          if (match[1]) {
            affiliations.add(match[1].trim());
          } else if (match[0]) {
            affiliations.add(match[0].trim());
          }
        }
      }
    }

    return Array.from(affiliations).slice(0, 5); // Limit to top 5 affiliations
  }
}

// Export singleton instance
export const academicService = new AcademicService();