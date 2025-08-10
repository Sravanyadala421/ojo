# LinkedIn API Integration

This document describes the LinkedIn API integration implementation for the KnowIt application.

## Overview

The LinkedIn integration provides professional information about individuals by connecting to LinkedIn's API. It includes comprehensive fallback mechanisms to ensure data availability even when the LinkedIn API is unavailable.

## Architecture

The LinkedIn integration consists of several components:

1. **LinkedInService** - Core API client for LinkedIn
2. **LinkedInAuthService** - OAuth authentication handling
3. **LinkedInFallbackService** - Fallback mechanisms when API is unavailable
4. **LinkedInIntegrationService** - Main service that orchestrates everything

## Setup and Configuration

### Environment Variables

Add the following variables to your `.env` file:

```env
# LinkedIn API Configuration
LINKEDIN_CLIENT_ID=your_linkedin_client_id
LINKEDIN_CLIENT_SECRET=your_linkedin_client_secret
LINKEDIN_REDIRECT_URI=http://localhost:3000/auth/linkedin/callback
LINKEDIN_ACCESS_TOKEN=your_access_token_for_development
```

### LinkedIn App Setup

1. Go to [LinkedIn Developer Portal](https://developer.linkedin.com/)
2. Create a new application
3. Configure OAuth 2.0 settings:
   - Authorized Redirect URLs: `http://localhost:3000/auth/linkedin/callback`
   - Scopes: `r_liteprofile`, `r_emailaddress`, `r_basicprofile`
4. Copy Client ID and Client Secret to your `.env` file

## Usage

### Basic Usage

```typescript
import { linkedInIntegrationService } from '../services/LinkedInIntegrationService';

// Initialize the service
await linkedInIntegrationService.initialize();

// Get professional data for a person
const professionalData = await linkedInIntegrationService.getProfessionalData('John Doe');

if (professionalData) {
  console.log(`Name: ${professionalData.profile.firstName} ${professionalData.profile.lastName}`);
  console.log(`Headline: ${professionalData.profile.headline}`);
  console.log(`Positions: ${professionalData.positions.length}`);
  console.log(`Education: ${professionalData.education.length}`);
}
```

### Career Timeline

```typescript
// Create career timeline from professional data
const timeline = await linkedInIntegrationService.getCareerTimeline('John Doe');

if (timeline) {
  console.log(`Total career duration: ${timeline.totalDuration} months`);
  console.log(`Number of events: ${timeline.events.length}`);
  console.log(`Career gaps: ${timeline.careerGaps.length}`);
  
  // Display timeline events
  timeline.events.forEach(event => {
    console.log(`${event.title} at ${event.organization} (${event.type})`);
  });
}
```

### Authentication Flow

```typescript
import { linkedInAuthService } from '../services/LinkedInAuthService';

// Generate authorization URL
const authUrl = linkedInAuthService.generateAuthUrl('random-state');
console.log('Visit this URL to authorize:', authUrl);

// After user authorization, exchange code for token
const token = await linkedInAuthService.exchangeCodeForToken(authorizationCode);
if (token) {
  linkedInIntegrationService.setAccessToken(token.access_token);
}
```

## Data Structures

### LinkedInProfessionalData

```typescript
interface LinkedInProfessionalData {
  profile: LinkedInProfile;
  positions: LinkedInPosition[];
  education: LinkedInEducation[];
  skills: LinkedInSkill[];
  certifications: LinkedInCertification[];
  publications: LinkedInPublication[];
}
```

### LinkedInCareerTimeline

```typescript
interface LinkedInCareerTimeline {
  events: LinkedInTimelineEvent[];
  totalDuration: number; // in months
  careerGaps: LinkedInCareerGap[];
}
```

## Fallback Mechanisms

The integration includes several fallback mechanisms when LinkedIn API is unavailable:

### 1. Cached Data Fallback
- Uses previously fetched LinkedIn data from cache
- Priority: High (5)

### 2. Web Scraping Fallback
- Scrapes publicly available LinkedIn profiles
- Priority: Medium (3)
- Requires `ENABLE_WEB_SCRAPING=true` in environment

### 3. Public Profile Fallback
- Creates minimal profile from public information
- Priority: Low (2)
- Always available

### Configuration

```typescript
// Configure fallback behavior
linkedInIntegrationService.updateConfig({
  enableFallback: true,
  maxRetries: 3,
  retryDelay: 1000
});
```

## Error Handling

The integration includes comprehensive error handling:

### Rate Limiting
- Automatic rate limiting with 200ms delays between requests
- Exponential backoff on rate limit errors

### API Errors
- Graceful handling of LinkedIn API errors
- Automatic fallback to alternative data sources
- Detailed error logging

### Network Issues
- Retry mechanism with configurable attempts
- Timeout handling (15 seconds default)
- Circuit breaker pattern for repeated failures

## Testing

### Unit Tests

Run the LinkedIn service tests:

```bash
npm test -- LinkedInService.test.ts
```

### Integration Tests

Use the example file to test the integration:

```typescript
import { runAllLinkedInExamples } from '../examples/linkedInIntegrationExample';

// Run all examples
await runAllLinkedInExamples();
```

## Service Health Monitoring

Check the health of LinkedIn integration:

```typescript
const health = await linkedInIntegrationService.getServiceHealth();
console.log('LinkedIn Integration Health:', health);
```

Returns:
```typescript
{
  linkedInAPI: boolean;        // LinkedIn API availability
  fallbackSources: string[];   // Available fallback sources
  isConfigured: boolean;       // API configuration status
  isInitialized: boolean;      // Service initialization status
}
```

## Performance Considerations

### Caching
- API responses are cached to reduce API calls
- Cache TTL configurable via environment variables
- Background refresh for popular profiles

### Rate Limiting
- Respects LinkedIn API rate limits
- Implements exponential backoff
- Queue management for high-volume requests

### Optimization
- Parallel API calls where possible
- Minimal data fetching (only required fields)
- Connection pooling for HTTP requests

## Security

### Authentication
- OAuth 2.0 flow implementation
- Secure token storage and management
- Token validation and refresh

### Data Protection
- No sensitive data logged
- Secure API key management
- HTTPS enforcement for all API calls

### Privacy
- Respects LinkedIn's terms of service
- Only accesses publicly available data
- User consent required for private data

## Troubleshooting

### Common Issues

1. **"LinkedIn API access token not set"**
   - Set `LINKEDIN_ACCESS_TOKEN` in `.env` file
   - Or complete OAuth flow to get token

2. **"LinkedIn API not configured"**
   - Set `LINKEDIN_CLIENT_ID` and `LINKEDIN_CLIENT_SECRET`
   - Verify LinkedIn app configuration

3. **Rate limit errors**
   - Reduce request frequency
   - Implement longer delays between requests
   - Use caching to reduce API calls

4. **No data returned**
   - Check if person exists on LinkedIn
   - Verify search query format
   - Enable fallback mechanisms

### Debug Mode

Enable debug logging:

```env
LOG_LEVEL=debug
```

This will provide detailed information about:
- API requests and responses
- Fallback mechanism usage
- Error details and stack traces
- Performance metrics

## API Reference

### LinkedInIntegrationService

#### Methods

- `initialize()` - Initialize the service
- `getProfessionalData(personName)` - Get professional data
- `getCareerTimeline(personName)` - Create career timeline
- `getServiceHealth()` - Check service health
- `setAccessToken(token)` - Set access token
- `generateAuthUrl(state?)` - Generate OAuth URL
- `exchangeCodeForToken(code)` - Exchange auth code for token

### LinkedInService

#### Methods

- `searchProfiles(query, limit?)` - Search for profiles
- `getProfileById(profileId)` - Get profile by ID
- `createCareerTimeline(data)` - Create timeline from data
- `checkApiAvailability()` - Check API availability

### LinkedInAuthService

#### Methods

- `generateAuthUrl(state?)` - Generate authorization URL
- `exchangeCodeForToken(code)` - Exchange code for token
- `validateToken(token)` - Validate access token
- `isConfigured()` - Check if API is configured

## Contributing

When contributing to the LinkedIn integration:

1. Follow the existing code patterns
2. Add comprehensive tests for new features
3. Update documentation for API changes
4. Respect LinkedIn's API terms of service
5. Implement proper error handling
6. Add logging for debugging purposes

## License

This LinkedIn integration is part of the KnowIt application and follows the same MIT license.