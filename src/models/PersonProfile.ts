import mongoose, { Schema, Document } from 'mongoose';

// Biographical information sub-schema
interface IBiographical {
  fullName: string;
  firstName?: string;
  lastName?: string;
  middleName?: string;
  birthDate?: Date;
  birthPlace?: string;
  deathDate?: Date;
  deathPlace?: string;
  nationality?: string;
  occupation?: string;
  currentRole?: string;
  biography?: string;
  aliases?: string[];
}

// Education information sub-schema
interface IEducation {
  institution: string;
  degree?: string;
  major?: string;
  minor?: string;
  startYear?: number;
  endYear?: number;
  graduationYear?: number;
  gpa?: number;
  honors?: string[];
  description?: string;
  // Enhanced source attribution fields
  source?: string;
  sourceUrl?: string;
  confidence?: number;
  sources?: string[];
  sourceAttribution?: {
    source: string;
    url?: string;
    fetchedAt: Date;
    dataPoint: string;
    credibilityScore: number;
  };
  sourceAttributions?: Array<{
    source: string;
    url?: string;
    fetchedAt: Date;
    dataPoint: string;
    credibilityScore: number;
  }>;
  conflictResolution?: {
    hasConflicts: boolean;
    alternativeVersions: any[];
    resolutionMethod: string;
    resolvedAt: Date;
  };
}

// Career milestone sub-schema
interface ICareerMilestone {
  title: string;
  company: string;
  startDate?: Date;
  endDate?: Date;
  isCurrent?: boolean;
  description?: string;
  location?: string;
  responsibilities?: string[];
  achievements?: string[];
  salary?: number;
  promotions?: Array<{
    title: string;
    date: Date;
    description?: string;
  }>;
  // Enhanced source attribution fields
  source?: string;
  sourceUrl?: string;
  confidence?: number;
  sources?: string[];
  sourceAttribution?: {
    source: string;
    url?: string;
    fetchedAt: Date;
    dataPoint: string;
    credibilityScore: number;
  };
  sourceAttributions?: Array<{
    source: string;
    url?: string;
    fetchedAt: Date;
    dataPoint: string;
    credibilityScore: number;
  }>;
  conflictResolution?: {
    hasConflicts: boolean;
    alternativeVersions: any[];
    resolutionMethod: string;
    resolvedAt: Date;
  };
}

// Achievement sub-schema
interface IAchievement {
  title: string;
  type: 'award' | 'patent' | 'publication' | 'recognition' | 'innovation' | 'other';
  date?: Date;
  description?: string;
  organization?: string;
  category?: string;
  significance?: 'local' | 'national' | 'international';
  externalLinks?: Array<{
    url: string;
    title: string;
    source: string;
  }>;
  // Enhanced source attribution fields
  source?: string;
  sourceUrl?: string;
  confidence?: number;
  sources?: string[];
  sourceAttribution?: {
    source: string;
    url?: string;
    fetchedAt: Date;
    dataPoint: string;
    credibilityScore: number;
  };
  sourceAttributions?: Array<{
    source: string;
    url?: string;
    fetchedAt: Date;
    dataPoint: string;
    credibilityScore: number;
  }>;
  conflictResolution?: {
    hasConflicts: boolean;
    alternativeVersions: any[];
    resolutionMethod: string;
    resolvedAt: Date;
  };
  metadata?: any;
}

// Data source tracking
interface IDataSource {
  source: string;
  url?: string;
  fetchedAt: Date;
  confidence: number;
  lastUpdated?: Date;
}

// Timeline event interface
interface ITimelineEvent {
  id: string;
  sequenceNumber: number;
  date: Date;
  type: 'education' | 'career' | 'achievement' | 'personal' | 'other';
  title: string;
  description?: string;
  source: string;
  confidence: number;
  sourceAttribution: {
    source: string;
    url?: string;
    fetchedAt: Date;
    dataPoint: string;
  };
  sources?: string[];
  sourceAttributions?: Array<{
    source: string;
    url?: string;
    fetchedAt: Date;
    dataPoint: string;
  }>;
  conflictResolution?: {
    hasConflicts: boolean;
    primarySource: string;
    alternativeVersions: any[];
    resolutionMethod: string;
    resolvedAt: Date;
  };
  metadata?: any;
}

// Main PersonProfile interface
export interface IPersonProfile extends Document {
  // Core identification
  personId: string;
  slug: string;
  
  // Biographical information
  biographical: IBiographical;
  
  // Education history
  education: IEducation[];
  
  // Career timeline
  career: ICareerMilestone[];
  
  // Achievements and recognitions
  achievements: IAchievement[];
  
  // Timeline of all events
  timeline?: ITimelineEvent[];
  
  // Data quality and sources
  dataSources: IDataSource[];
  dataQuality: {
    completeness: number; // 0-100 percentage
    accuracy: number; // 0-100 percentage
    freshness: Date; // Last update timestamp
    sourceCount: number;
  };
  
  // Search and performance optimization
  searchKeywords: string[];
  popularityScore: number;
  viewCount: number;
  lastViewed?: Date;
  
  // Cache management
  cacheExpiry: Date;
  lastFetched: Date;
  
  // Metadata
  createdAt: Date;
  updatedAt: Date;
  isActive: boolean;
  isPublic: boolean;
}

// Biographical sub-schema
const BiographicalSchema = new Schema<IBiographical>({
  fullName: { type: String, required: true, trim: true },
  firstName: { type: String, trim: true },
  lastName: { type: String, trim: true },
  middleName: { type: String, trim: true },
  birthDate: { type: Date },
  birthPlace: { type: String, trim: true },
  deathDate: { type: Date },
  deathPlace: { type: String, trim: true },
  nationality: { type: String, trim: true },
  occupation: { type: String, trim: true },
  currentRole: { type: String, trim: true },
  biography: { type: String, trim: true },
  aliases: [{ type: String, trim: true }]
}, { _id: false });

// Education sub-schema
const EducationSchema = new Schema<IEducation>({
  institution: { type: String, required: true, trim: true },
  degree: { type: String, trim: true },
  major: { type: String, trim: true },
  minor: { type: String, trim: true },
  startYear: { type: Number, min: 1800, max: new Date().getFullYear() + 10 },
  endYear: { type: Number, min: 1800, max: new Date().getFullYear() + 10 },
  graduationYear: { type: Number, min: 1800, max: new Date().getFullYear() + 10 },
  gpa: { type: Number, min: 0, max: 4.0 },
  honors: [{ type: String, trim: true }],
  description: { type: String, trim: true }
}, { _id: false });

// Career milestone sub-schema
const CareerMilestoneSchema = new Schema<ICareerMilestone>({
  title: { type: String, required: true, trim: true },
  company: { type: String, required: true, trim: true },
  startDate: { type: Date },
  endDate: { type: Date },
  isCurrent: { type: Boolean, default: false },
  description: { type: String, trim: true },
  location: { type: String, trim: true },
  responsibilities: [{ type: String, trim: true }],
  achievements: [{ type: String, trim: true }],
  salary: { type: Number, min: 0 },
  promotions: [{
    title: { type: String, required: true, trim: true },
    date: { type: Date, required: true },
    description: { type: String, trim: true }
  }]
}, { _id: false });

// Achievement sub-schema
const AchievementSchema = new Schema<IAchievement>({
  title: { type: String, required: true, trim: true },
  type: { 
    type: String, 
    required: true,
    enum: ['award', 'patent', 'publication', 'recognition', 'innovation', 'other']
  },
  date: { type: Date },
  description: { type: String, trim: true },
  organization: { type: String, trim: true },
  category: { type: String, trim: true },
  significance: { 
    type: String, 
    enum: ['local', 'national', 'international'],
    default: 'local'
  },
  externalLinks: [{
    url: { type: String, required: true, trim: true },
    title: { type: String, required: true, trim: true },
    source: { type: String, required: true, trim: true }
  }]
}, { _id: false });

// Data source sub-schema
const DataSourceSchema = new Schema<IDataSource>({
  source: { type: String, required: true, trim: true },
  url: { type: String, trim: true },
  fetchedAt: { type: Date, required: true, default: Date.now },
  confidence: { type: Number, required: true, min: 0, max: 1 },
  lastUpdated: { type: Date }
}, { _id: false });

// Main PersonProfile schema
const PersonProfileSchema = new Schema<IPersonProfile>({
  // Core identification
  personId: { 
    type: String, 
    required: true, 
    unique: true, 
    trim: true
  },
  slug: { 
    type: String, 
    required: true, 
    unique: true, 
    trim: true,
    lowercase: true
  },
  
  // Biographical information
  biographical: { type: BiographicalSchema, required: true },
  
  // Education history
  education: [EducationSchema],
  
  // Career timeline
  career: [CareerMilestoneSchema],
  
  // Achievements and recognitions
  achievements: [AchievementSchema],
  
  // Data quality and sources
  dataSources: [DataSourceSchema],
  dataQuality: {
    completeness: { type: Number, min: 0, max: 100, default: 0 },
    accuracy: { type: Number, min: 0, max: 100, default: 0 },
    freshness: { type: Date, default: Date.now },
    sourceCount: { type: Number, min: 0, default: 0 }
  },
  
  // Search and performance optimization
  searchKeywords: [{ type: String, trim: true, lowercase: true }],
  popularityScore: { type: Number, default: 0, min: 0 },
  viewCount: { type: Number, default: 0, min: 0 },
  lastViewed: { type: Date },
  
  // Cache management
  cacheExpiry: { 
    type: Date, 
    required: true,
    default: () => new Date(Date.now() + 24 * 60 * 60 * 1000) // 24 hours from now
  },
  lastFetched: { type: Date, required: true, default: Date.now },
  
  // Metadata
  isActive: { type: Boolean, default: true },
  isPublic: { type: Boolean, default: true }
}, {
  timestamps: true, // Automatically adds createdAt and updatedAt
  collection: 'person_profiles'
});

// Indexes for search optimization and performance
PersonProfileSchema.index({ 
  'biographical.fullName': 'text', 
  'biographical.aliases': 'text', 
  'biographical.occupation': 'text',
  'biographical.currentRole': 'text',
  'biographical.biography': 'text',
  searchKeywords: 'text' 
}, {
  weights: {
    'biographical.fullName': 10,
    'biographical.aliases': 8,
    'biographical.occupation': 5,
    'biographical.currentRole': 5,
    'biographical.biography': 2,
    searchKeywords: 3
  },
  name: 'search_text_index'
});

PersonProfileSchema.index({ 'biographical.fullName': 1 });
PersonProfileSchema.index({ 'biographical.firstName': 1 });
PersonProfileSchema.index({ 'biographical.lastName': 1 });
PersonProfileSchema.index({ slug: 1 });
PersonProfileSchema.index({ personId: 1 });
PersonProfileSchema.index({ popularityScore: -1 });
PersonProfileSchema.index({ viewCount: -1 });
PersonProfileSchema.index({ cacheExpiry: 1 });
PersonProfileSchema.index({ lastFetched: 1 });
PersonProfileSchema.index({ 'biographical.occupation': 1 });
PersonProfileSchema.index({ 'biographical.nationality': 1 });
PersonProfileSchema.index({ createdAt: -1 });
PersonProfileSchema.index({ updatedAt: -1 });

// Compound indexes for common queries
PersonProfileSchema.index({ isActive: 1, isPublic: 1 });
PersonProfileSchema.index({ popularityScore: -1, viewCount: -1 });
PersonProfileSchema.index({ 'biographical.fullName': 1, isActive: 1 });
PersonProfileSchema.index({ 'biographical.fullName': 1, isActive: 1, isPublic: 1 });

// Fuzzy search indexes
PersonProfileSchema.index({ 'biographical.fullName': 1, popularityScore: -1 });
PersonProfileSchema.index({ 'biographical.aliases': 1, popularityScore: -1 });
PersonProfileSchema.index({ searchKeywords: 1, popularityScore: -1 });

// Auto-complete indexes for search suggestions
PersonProfileSchema.index({ 'biographical.fullName': 1, 'biographical.occupation': 1 });
PersonProfileSchema.index({ 'career.company': 1 });
PersonProfileSchema.index({ 'education.institution': 1 });

// Additional search performance indexes
PersonProfileSchema.index({ 'biographical.fullName': 1, popularityScore: -1, isActive: 1, isPublic: 1 });
PersonProfileSchema.index({ searchKeywords: 1, popularityScore: -1, isActive: 1, isPublic: 1 });

// Pre-save middleware for data validation and processing
PersonProfileSchema.pre('save', function(next) {
  // Generate slug from full name if not provided
  if (!this.slug && this.biographical.fullName) {
    this.slug = this.biographical.fullName
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .trim();
  }
  
  // Generate search keywords
  const keywords = new Set<string>();
  
  // Add name variations
  if (this.biographical.fullName) keywords.add(this.biographical.fullName.toLowerCase());
  if (this.biographical.firstName) keywords.add(this.biographical.firstName.toLowerCase());
  if (this.biographical.lastName) keywords.add(this.biographical.lastName.toLowerCase());
  if (this.biographical.aliases) {
    this.biographical.aliases.forEach(alias => keywords.add(alias.toLowerCase()));
  }
  
  // Add occupation and role
  if (this.biographical.occupation) keywords.add(this.biographical.occupation.toLowerCase());
  if (this.biographical.currentRole) keywords.add(this.biographical.currentRole.toLowerCase());
  
  // Add company names from career
  this.career.forEach(job => {
    keywords.add(job.company.toLowerCase());
    keywords.add(job.title.toLowerCase());
  });
  
  // Add education institutions
  this.education.forEach(edu => {
    keywords.add(edu.institution.toLowerCase());
    if (edu.degree) keywords.add(edu.degree.toLowerCase());
  });
  
  this.searchKeywords = Array.from(keywords);
  
  // Update data quality metrics
  this.dataQuality.sourceCount = this.dataSources.length;
  this.dataQuality.freshness = new Date();
  
  next();
});

// Instance methods
PersonProfileSchema.methods.updateViewCount = function() {
  this.viewCount += 1;
  this.lastViewed = new Date();
  return this.save();
};

PersonProfileSchema.methods.isExpired = function(): boolean {
  return new Date() > this.cacheExpiry;
};

PersonProfileSchema.methods.refreshCache = function(hours: number = 24) {
  this.cacheExpiry = new Date(Date.now() + hours * 60 * 60 * 1000);
  this.lastFetched = new Date();
};

// Static methods
PersonProfileSchema.statics.findBySlug = function(slug: string) {
  return this.findOne({ slug, isActive: true, isPublic: true });
};

PersonProfileSchema.statics.findExpired = function() {
  return this.find({ 
    cacheExpiry: { $lt: new Date() },
    isActive: true 
  });
};

PersonProfileSchema.statics.searchByName = function(query: string, limit: number = 10) {
  return this.find(
    { 
      $text: { $search: query },
      isActive: true,
      isPublic: true
    },
    { score: { $meta: 'textScore' } }
  )
  .sort({ score: { $meta: 'textScore' }, popularityScore: -1 })
  .limit(limit);
};

export const PersonProfile = mongoose.model<IPersonProfile>('PersonProfile', PersonProfileSchema);