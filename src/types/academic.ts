export interface AcademicSearchResult {
  id: string;
  title: string;
  authors: string[];
  year: number;
  venue: string;
  citationCount: number;
  url: string;
  snippet: string;
  source: 'google_scholar' | 'crossref' | 'semantic_scholar' | 'university_db';
}

export interface EducationRecord {
  institution: string;
  degree?: string | undefined;
  field?: string | undefined;
  startYear?: number | undefined;
  endYear?: number | undefined;
  location?: string | undefined;
  achievements?: string[] | undefined;
  verified: boolean;
  confidence: number;
  source: string;
}

export interface Publication {
  title: string;
  authors: string[];
  year: number;
  venue: string;
  type: 'journal' | 'conference' | 'book' | 'thesis' | 'patent' | 'other';
  citationCount?: number;
  doi?: string;
  url?: string;
  abstract?: string;
  confidence: number;
  source: string;
}

export interface AcademicProfile {
  personName: string;
  affiliations: string[];
  educationHistory: EducationRecord[];
  publications: Publication[];
  researchInterests: string[];
  hIndex?: number;
  totalCitations?: number;
  verified: boolean;
  lastUpdated: Date;
  sources: string[];
}

export interface GoogleScholarProfile {
  name: string;
  affiliation: string;
  email_domain?: string;
  interests: string[];
  citedby: number;
  hindex: number;
  hindex5y: number;
  i10index: number;
  i10index5y: number;
  publications: GoogleScholarPublication[];
}

export interface GoogleScholarPublication {
  title: string;
  authors: string;
  venue: string;
  year: number;
  citedby: number;
  url: string;
}

export interface CrossRefWork {
  DOI: string;
  title: string[];
  author: Array<{
    given: string;
    family: string;
    affiliation?: Array<{ name: string }>;
  }>;
  'published-print'?: { 'date-parts': number[][] };
  'published-online'?: { 'date-parts': number[][] };
  'container-title': string[];
  type: string;
  'is-referenced-by-count': number;
  URL: string;
  abstract?: string;
}

export interface SemanticScholarPaper {
  paperId: string;
  title: string;
  authors: Array<{
    authorId: string;
    name: string;
    affiliations?: string[];
  }>;
  year: number;
  venue: string;
  citationCount: number;
  influentialCitationCount: number;
  url: string;
  abstract?: string;
}

export interface SemanticScholarAuthor {
  authorId: string;
  name: string;
  affiliations: string[];
  paperCount: number;
  citationCount: number;
  hIndex: number;
  papers: SemanticScholarPaper[];
}

export interface UniversityProfile {
  name: string;
  title: string;
  department: string;
  university: string;
  email?: string;
  phone?: string;
  office?: string;
  education: EducationRecord[];
  researchInterests: string[];
  publications: string[];
  courses: string[];
  bio?: string;
  imageUrl?: string;
  profileUrl: string;
}

export interface AcademicApiError {
  error: {
    code: string;
    message: string;
    details?: any;
  };
}

export interface AcademicSearchOptions {
  maxResults?: number;
  yearRange?: {
    start: number;
    end: number;
  };
  venue?: string;
  includePatents?: boolean;
  minCitations?: number;
  sortBy?: 'relevance' | 'citations' | 'year';
}