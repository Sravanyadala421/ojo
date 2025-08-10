import { LinkedInService } from '../services/LinkedInService';
import { LinkedInAuthService } from '../services/LinkedInAuthService';
import axios from 'axios';
import logger from '../utils/logger';

// Mock axios
jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

// Mock logger
jest.mock('../utils/logger', () => ({
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn()
}));

describe('LinkedInService', () => {
  let linkedInService: LinkedInService;
  let mockAxiosInstance: any;

  beforeEach(() => {
    // Reset all mocks
    jest.clearAllMocks();
    
    // Create mock axios instance
    mockAxiosInstance = {
      get: jest.fn(),
      post: jest.fn(),
      interceptors: {
        request: { use: jest.fn() },
        response: { use: jest.fn() }
      }
    };
    
    mockedAxios.create.mockReturnValue(mockAxiosInstance);
    
    // Create new service instance
    linkedInService = new LinkedInService();
    linkedInService.setAccessToken('mock-access-token');
  });

  describe('searchProfiles', () => {
    it('should search for LinkedIn profiles successfully', async () => {
      const mockSearchResponse = {
        data: {
          elements: [
            {
              id: 'profile-1',
              firstName: 'John',
              lastName: 'Doe',
              headline: 'Software Engineer',
              location: { name: 'San Francisco, CA' },
              industry: 'Technology'
            },
            {
              id: 'profile-2',
              firstName: 'Jane',
              lastName: 'Smith',
              headline: 'Product Manager',
              location: { name: 'New York, NY' },
              industry: 'Technology'
            }
          ]
        }
      };

      mockAxiosInstance.get.mockResolvedValue(mockSearchResponse);

      const results = await linkedInService.searchProfiles('John Doe', 10);

      expect(results).toHaveLength(2);
      expect(results[0]).toEqual({
        id: 'profile-1',
        firstName: 'John',
        lastName: 'Doe',
        headline: 'Software Engineer',
        location: 'San Francisco, CA',
        industry: 'Technology',
        profilePicture: undefined,
        publicProfileUrl: undefined,
        relevanceScore: 1.0
      });
      expect(mockAxiosInstance.get).toHaveBeenCalledWith('/peopleSearch', {
        params: {
          q: 'people',
          keywords: 'John Doe',
          count: 10,
          start: 0
        }
      });
    });

    it('should return empty array when no access token is set', async () => {
      const serviceWithoutToken = new LinkedInService();
      
      const results = await serviceWithoutToken.searchProfiles('John Doe');
      
      expect(results).toEqual([]);
      expect(logger.warn).toHaveBeenCalledWith('LinkedIn API access token not set, returning empty results');
    });

    it('should handle API errors gracefully', async () => {
      mockAxiosInstance.get.mockRejectedValue(new Error('API Error'));

      const results = await linkedInService.searchProfiles('John Doe');

      expect(results).toEqual([]);
      expect(logger.error).toHaveBeenCalledWith('Error searching LinkedIn:', undefined, expect.any(Error));
    });
  });

  describe('getProfileById', () => {
    it('should fetch complete profile data successfully', async () => {
      const mockProfileResponse = {
        data: {
          id: 'profile-1',
          firstName: 'John',
          lastName: 'Doe',
          headline: 'Software Engineer',
          summary: 'Experienced software engineer...',
          location: { name: 'San Francisco, CA', country: 'US' },
          industry: 'Technology'
        }
      };

      const mockPositionsResponse = {
        data: {
          elements: [
            {
              id: 'pos-1',
              title: 'Senior Software Engineer',
              companyName: 'Tech Corp',
              startDate: { year: 2020, month: 1 },
              endDate: { year: 2023, month: 12 },
              isCurrent: false
            }
          ]
        }
      };

      const mockEducationResponse = {
        data: {
          elements: [
            {
              id: 'edu-1',
              schoolName: 'Stanford University',
              degree: 'Bachelor of Science',
              fieldOfStudy: 'Computer Science',
              startDate: { year: 2016 },
              endDate: { year: 2020 }
            }
          ]
        }
      };

      // Mock all API calls
      mockAxiosInstance.get
        .mockResolvedValueOnce(mockProfileResponse) // Profile
        .mockResolvedValueOnce(mockPositionsResponse) // Positions
        .mockResolvedValueOnce(mockEducationResponse) // Education
        .mockResolvedValueOnce({ data: { elements: [] } }) // Skills
        .mockResolvedValueOnce({ data: { elements: [] } }) // Certifications
        .mockResolvedValueOnce({ data: { elements: [] } }); // Publications

      const result = await linkedInService.getProfileById('profile-1');

      expect(result).toBeDefined();
      expect(result?.profile.firstName).toBe('John');
      expect(result?.profile.lastName).toBe('Doe');
      expect(result?.positions).toHaveLength(1);
      expect(result?.education).toHaveLength(1);
      expect(result?.positions[0].title).toBe('Senior Software Engineer');
      expect(result?.education[0].schoolName).toBe('Stanford University');
    });

    it('should return null when no access token is set', async () => {
      const serviceWithoutToken = new LinkedInService();
      
      const result = await serviceWithoutToken.getProfileById('profile-1');
      
      expect(result).toBeNull();
      expect(logger.warn).toHaveBeenCalledWith('LinkedIn API access token not set, cannot fetch profile');
    });

    it('should handle profile fetch errors gracefully', async () => {
      mockAxiosInstance.get.mockRejectedValue(new Error('Profile not found'));

      const result = await linkedInService.getProfileById('invalid-profile');

      expect(result).toBeNull();
      expect(logger.error).toHaveBeenCalledWith('Error fetching LinkedIn profile invalid-profile:', undefined, expect.any(Error));
    });
  });

  describe('createCareerTimeline', () => {
    it('should create career timeline from professional data', () => {
      const mockProfessionalData = {
        profile: {
          id: 'profile-1',
          firstName: 'John',
          lastName: 'Doe',
          headline: 'Software Engineer'
        },
        positions: [
          {
            id: 'pos-1',
            title: 'Software Engineer',
            companyName: 'Tech Corp',
            startDate: { year: 2020, month: 1 },
            endDate: { year: 2022, month: 12 },
            isCurrent: false
          },
          {
            id: 'pos-2',
            title: 'Senior Software Engineer',
            companyName: 'Big Tech',
            startDate: { year: 2023, month: 2 },
            isCurrent: true
          }
        ],
        education: [
          {
            id: 'edu-1',
            schoolName: 'Stanford University',
            degree: 'Bachelor of Science',
            startDate: { year: 2016, month: 9 },
            endDate: { year: 2020, month: 6 }
          }
        ],
        skills: [],
        certifications: [],
        publications: []
      };

      const timeline = linkedInService.createCareerTimeline(mockProfessionalData);

      expect(timeline.events).toHaveLength(3); // 2 positions + 1 education
      expect(timeline.events[0].type).toBe('education');
      expect(timeline.events[1].type).toBe('position');
      expect(timeline.events[2].type).toBe('position');
      expect(timeline.careerGaps).toHaveLength(1); // Gap between positions
      expect(timeline.totalDuration).toBeGreaterThan(0);
    });

    it('should handle empty professional data', () => {
      const mockProfessionalData = {
        profile: {
          id: 'profile-1',
          firstName: 'John',
          lastName: 'Doe'
        },
        positions: [],
        education: [],
        skills: [],
        certifications: [],
        publications: []
      };

      const timeline = linkedInService.createCareerTimeline(mockProfessionalData);

      expect(timeline.events).toHaveLength(0);
      expect(timeline.careerGaps).toHaveLength(0);
      expect(timeline.totalDuration).toBe(0);
    });
  });

  describe('getProfessionalDataByName', () => {
    it('should get professional data by searching for name', async () => {
      const mockSearchResponse = {
        data: {
          elements: [
            {
              id: 'profile-1',
              firstName: 'John',
              lastName: 'Doe',
              headline: 'Software Engineer'
            }
          ]
        }
      };

      const mockProfileResponse = {
        data: {
          id: 'profile-1',
          firstName: 'John',
          lastName: 'Doe',
          headline: 'Software Engineer'
        }
      };

      // Mock search and profile fetch
      mockAxiosInstance.get
        .mockResolvedValueOnce(mockSearchResponse) // Search
        .mockResolvedValueOnce(mockProfileResponse) // Profile
        .mockResolvedValueOnce({ data: { elements: [] } }) // Positions
        .mockResolvedValueOnce({ data: { elements: [] } }) // Education
        .mockResolvedValueOnce({ data: { elements: [] } }) // Skills
        .mockResolvedValueOnce({ data: { elements: [] } }) // Certifications
        .mockResolvedValueOnce({ data: { elements: [] } }); // Publications

      const result = await linkedInService.getProfessionalDataByName('John Doe');

      expect(result).toBeDefined();
      expect(result?.profile.firstName).toBe('John');
      expect(result?.profile.lastName).toBe('Doe');
    });

    it('should return null when no profiles found', async () => {
      mockAxiosInstance.get.mockResolvedValue({ data: { elements: [] } });

      const result = await linkedInService.getProfessionalDataByName('Unknown Person');

      expect(result).toBeNull();
      expect(logger.warn).toHaveBeenCalledWith('No LinkedIn profiles found for: Unknown Person');
    });
  });

  describe('checkApiAvailability', () => {
    it('should return true when API is available', async () => {
      mockAxiosInstance.get.mockResolvedValue({ status: 200 });

      const isAvailable = await linkedInService.checkApiAvailability();

      expect(isAvailable).toBe(true);
      expect(mockAxiosInstance.get).toHaveBeenCalledWith('/me', {
        params: { projection: '(id)' }
      });
    });

    it('should return false when no access token is set', async () => {
      const serviceWithoutToken = new LinkedInService();

      const isAvailable = await serviceWithoutToken.checkApiAvailability();

      expect(isAvailable).toBe(false);
      expect(logger.warn).toHaveBeenCalledWith('LinkedIn API access token not configured');
    });

    it('should return false when API call fails', async () => {
      mockAxiosInstance.get.mockRejectedValue(new Error('API Error'));

      const isAvailable = await linkedInService.checkApiAvailability();

      expect(isAvailable).toBe(false);
      expect(logger.error).toHaveBeenCalledWith('LinkedIn API availability check failed:', undefined, expect.any(Error));
    });
  });
});

describe('LinkedInAuthService', () => {
  let linkedInAuthService: LinkedInAuthService;

  beforeEach(() => {
    jest.clearAllMocks();
    
    // Mock environment variables
    process.env.LINKEDIN_CLIENT_ID = 'test-client-id';
    process.env.LINKEDIN_CLIENT_SECRET = 'test-client-secret';
    process.env.LINKEDIN_REDIRECT_URI = 'http://localhost:3000/auth/linkedin/callback';
    
    linkedInAuthService = new LinkedInAuthService();
  });

  describe('generateAuthUrl', () => {
    it('should generate valid authorization URL', () => {
      const authUrl = linkedInAuthService.generateAuthUrl('test-state');

      expect(authUrl).toContain('https://www.linkedin.com/oauth/v2/authorization');
      expect(authUrl).toContain('client_id=test-client-id');
      expect(authUrl).toContain('state=test-state');
      expect(authUrl).toContain('response_type=code');
    });

    it('should generate random state when not provided', () => {
      const authUrl1 = linkedInAuthService.generateAuthUrl();
      const authUrl2 = linkedInAuthService.generateAuthUrl();

      expect(authUrl1).not.toBe(authUrl2);
      expect(authUrl1).toContain('state=');
      expect(authUrl2).toContain('state=');
    });
  });

  describe('exchangeCodeForToken', () => {
    it('should exchange authorization code for access token', async () => {
      const mockTokenResponse = {
        status: 200,
        data: {
          access_token: 'test-access-token',
          expires_in: 3600,
          token_type: 'Bearer',
          scope: 'r_liteprofile r_emailaddress'
        }
      };

      mockedAxios.post.mockResolvedValue(mockTokenResponse);

      const token = await linkedInAuthService.exchangeCodeForToken('test-code');

      expect(token).toEqual({
        access_token: 'test-access-token',
        expires_in: 3600,
        token_type: 'Bearer',
        scope: 'r_liteprofile r_emailaddress'
      });
      expect(mockedAxios.post).toHaveBeenCalledWith(
        'https://www.linkedin.com/oauth/v2/accessToken',
        expect.any(URLSearchParams),
        expect.objectContaining({
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            'Accept': 'application/json'
          }
        })
      );
    });

    it('should return null on API error', async () => {
      mockedAxios.post.mockRejectedValue(new Error('Network error'));

      const token = await linkedInAuthService.exchangeCodeForToken('test-code');

      expect(token).toBeNull();
      expect(logger.error).toHaveBeenCalledWith('Error exchanging LinkedIn authorization code:', undefined, expect.any(Error));
    });
  });

  describe('validateToken', () => {
    it('should return true for valid token', async () => {
      mockedAxios.get.mockResolvedValue({ status: 200 });

      const isValid = await linkedInAuthService.validateToken('valid-token');

      expect(isValid).toBe(true);
      expect(mockedAxios.get).toHaveBeenCalledWith('https://api.linkedin.com/v2/me', {
        headers: {
          'Authorization': 'Bearer valid-token',
          'Accept': 'application/json'
        },
        timeout: 5000
      });
    });

    it('should return false for invalid token', async () => {
      mockedAxios.get.mockRejectedValue(new Error('Unauthorized'));

      const isValid = await linkedInAuthService.validateToken('invalid-token');

      expect(isValid).toBe(false);
      expect(logger.error).toHaveBeenCalledWith('LinkedIn token validation failed:', undefined, expect.any(Error));
    });
  });

  describe('isConfigured', () => {
    it('should return true when properly configured', () => {
      expect(linkedInAuthService.isConfigured()).toBe(true);
    });

    it('should return false when not configured', () => {
      delete process.env.LINKEDIN_CLIENT_ID;
      delete process.env.LINKEDIN_CLIENT_SECRET;
      
      const unconfiguredService = new LinkedInAuthService();
      
      expect(unconfiguredService.isConfigured()).toBe(false);
    });
  });
});