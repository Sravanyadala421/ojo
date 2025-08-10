import axios from 'axios';
import logger from '../utils/logger';
import { LinkedInAuthToken } from '../types/linkedin';

export class LinkedInAuthService {
  private readonly clientId: string;
  private readonly clientSecret: string;
  private readonly redirectUri: string;
  private readonly authBaseUrl = 'https://www.linkedin.com/oauth/v2';
  private readonly tokenUrl = 'https://www.linkedin.com/oauth/v2/accessToken';

  constructor() {
    this.clientId = process.env.LINKEDIN_CLIENT_ID || '';
    this.clientSecret = process.env.LINKEDIN_CLIENT_SECRET || '';
    this.redirectUri = process.env.LINKEDIN_REDIRECT_URI || 'http://localhost:3000/auth/linkedin/callback';

    if (!this.clientId || !this.clientSecret) {
      logger.warn('LinkedIn API credentials not configured. LinkedIn integration will be disabled.');
    }
  }

  /**
   * Generate LinkedIn OAuth authorization URL
   */
  generateAuthUrl(state?: string): string {
    const scopes = [
      'r_liteprofile',
      'r_emailaddress',
      'r_basicprofile',
      'r_organization_social'
    ].join(' ');

    const params = new URLSearchParams({
      response_type: 'code',
      client_id: this.clientId,
      redirect_uri: this.redirectUri,
      state: state || this.generateRandomState(),
      scope: scopes
    });

    const authUrl = `${this.authBaseUrl}/authorization?${params.toString()}`;
    logger.info('Generated LinkedIn auth URL');
    
    return authUrl;
  }

  /**
   * Exchange authorization code for access token
   */
  async exchangeCodeForToken(code: string): Promise<LinkedInAuthToken | null> {
    try {
      const params = new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri: this.redirectUri,
        client_id: this.clientId,
        client_secret: this.clientSecret
      });

      logger.info('Exchanging LinkedIn authorization code for access token');

      const response = await axios.post(this.tokenUrl, params, {
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Accept': 'application/json'
        },
        timeout: 10000
      });

      if (response.status === 200 && response.data.access_token) {
        logger.info('Successfully obtained LinkedIn access token');
        return {
          access_token: response.data.access_token,
          expires_in: response.data.expires_in,
          token_type: response.data.token_type || 'Bearer',
          scope: response.data.scope || ''
        };
      }

      logger.error('Invalid response from LinkedIn token endpoint:', response.data);
      return null;

    } catch (error) {
      logger.error('Error exchanging LinkedIn authorization code:', undefined, error);
      return null;
    }
  }

  /**
   * Refresh an existing access token
   */
  async refreshToken(refreshToken: string): Promise<LinkedInAuthToken | null> {
    try {
      const params = new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: refreshToken,
        client_id: this.clientId,
        client_secret: this.clientSecret
      });

      logger.info('Refreshing LinkedIn access token');

      const response = await axios.post(this.tokenUrl, params, {
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Accept': 'application/json'
        },
        timeout: 10000
      });

      if (response.status === 200 && response.data.access_token) {
        logger.info('Successfully refreshed LinkedIn access token');
        return {
          access_token: response.data.access_token,
          expires_in: response.data.expires_in,
          token_type: response.data.token_type || 'Bearer',
          scope: response.data.scope || ''
        };
      }

      logger.error('Invalid response from LinkedIn token refresh:', response.data);
      return null;

    } catch (error) {
      logger.error('Error refreshing LinkedIn access token:', undefined, error);
      return null;
    }
  }

  /**
   * Validate an access token by making a test API call
   */
  async validateToken(accessToken: string): Promise<boolean> {
    try {
      const response = await axios.get('https://api.linkedin.com/v2/me', {
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Accept': 'application/json'
        },
        timeout: 5000
      });

      return response.status === 200;
    } catch (error) {
      logger.error('LinkedIn token validation failed:', undefined, error);
      return false;
    }
  }

  /**
   * Generate a random state parameter for OAuth security
   */
  private generateRandomState(): string {
    return Math.random().toString(36).substring(2, 15) + 
           Math.random().toString(36).substring(2, 15);
  }

  /**
   * Check if LinkedIn API is properly configured
   */
  isConfigured(): boolean {
    return !!(this.clientId && this.clientSecret);
  }

  /**
   * Get stored access token from environment (for development/testing)
   */
  getStoredAccessToken(): string | null {
    return process.env.LINKEDIN_ACCESS_TOKEN || null;
  }
}

// Export singleton instance
export const linkedInAuthService = new LinkedInAuthService();