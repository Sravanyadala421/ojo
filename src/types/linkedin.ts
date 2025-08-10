export interface LinkedInProfile {
  id: string;
  firstName: string;
  lastName: string;
  headline?: string;
  summary?: string;
  location?: {
    name: string;
    country: string;
  };
  industry?: string;
  profilePicture?: string;
  publicProfileUrl?: string;
}

export interface LinkedInPosition {
  id: string;
  title: string;
  companyName: string;
  companyId?: string;
  companyLogo?: string;
  location?: {
    name: string;
    country: string;
  };
  description?: string;
  startDate: {
    month?: number;
    year: number;
  };
  endDate?: {
    month?: number;
    year: number;
  };
  isCurrent: boolean;
}

export interface LinkedInEducation {
  id: string;
  schoolName: string;
  schoolId?: string;
  schoolLogo?: string;
  degree?: string;
  fieldOfStudy?: string;
  startDate?: {
    month?: number;
    year: number;
  };
  endDate?: {
    month?: number;
    year: number;
  };
  grade?: string;
  activities?: string;
  description?: string;
}

export interface LinkedInSkill {
  id: string;
  name: string;
  endorsementCount?: number;
}

export interface LinkedInCertification {
  id: string;
  name: string;
  authority: string;
  licenseNumber?: string;
  startDate?: {
    month?: number;
    year: number;
  };
  endDate?: {
    month?: number;
    year: number;
  };
  url?: string;
}

export interface LinkedInPublication {
  id: string;
  name: string;
  publisher?: string;
  publishedDate?: {
    month?: number;
    year: number;
  };
  description?: string;
  url?: string;
  authors?: string[];
}

export interface LinkedInProfessionalData {
  profile: LinkedInProfile;
  positions: LinkedInPosition[];
  education: LinkedInEducation[];
  skills: LinkedInSkill[];
  certifications: LinkedInCertification[];
  publications: LinkedInPublication[];
  connections?: number;
  followers?: number;
}

export interface LinkedInSearchResult {
  id: string;
  firstName: string;
  lastName: string;
  headline?: string;
  location?: string;
  industry?: string;
  profilePicture?: string;
  publicProfileUrl?: string;
  relevanceScore: number;
}

export interface LinkedInApiError {
  error: {
    status: number;
    code: string;
    message: string;
  };
}

export interface LinkedInAuthToken {
  access_token: string;
  expires_in: number;
  token_type: string;
  scope: string;
}

export interface LinkedInCareerTimeline {
  events: LinkedInTimelineEvent[];
  totalDuration: number; // in months
  careerGaps: LinkedInCareerGap[];
}

export interface LinkedInTimelineEvent {
  id: string;
  type: 'position' | 'education' | 'certification' | 'publication';
  title: string;
  organization: string;
  startDate: Date;
  endDate?: Date;
  duration: number; // in months
  description?: string;
  location?: string;
  isCurrent: boolean;
}

export interface LinkedInCareerGap {
  startDate: Date;
  endDate: Date;
  duration: number; // in months
  type: 'employment' | 'education';
}