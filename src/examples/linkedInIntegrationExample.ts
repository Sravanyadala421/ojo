/**
 * Example demonstrating LinkedIn API integration usage
 * This file shows how to use the LinkedIn services in practice
 */

import { linkedInIntegrationService } from '../services/LinkedInIntegrationService';
import { linkedInService } from '../services/LinkedInService';
import { linkedInAuthService } from '../services/LinkedInAuthService';
import logger from '../utils/logger';

/**
 * Example: Basic LinkedIn integration workflow
 */
export async function basicLinkedInIntegrationExample() {
  try {
    console.log('=== LinkedIn Integration Example ===\n');

    // 1. Initialize the integration service
    console.log('1. Initializing LinkedIn integration service...');
    await linkedInIntegrationService.initialize();

    // 2. Check service health
    console.log('2. Checking service health...');
    const health = await linkedInIntegrationService.getServiceHealth();
    console.log('Service Health:', JSON.stringify(health, null, 2));

    // 3. Try to get professional data for a person
    const personName = 'John Doe';
    console.log(`\n3. Getting professional data for: ${personName}`);
    
    const professionalData = await linkedInIntegrationService.getProfessionalData(personName);
    
    if (professionalData) {
      console.log('Professional Data Retrieved:');
      console.log(`- Name: ${professionalData.profile.firstName} ${professionalData.profile.lastName}`);
      console.log(`- Headline: ${professionalData.profile.headline || 'N/A'}`);
      console.log(`- Positions: ${professionalData.positions.length}`);
      console.log(`- Education: ${professionalData.education.length}`);
      console.log(`- Skills: ${professionalData.skills.length}`);
    } else {
      console.log('No professional data available');
    }

    // 4. Try to create career timeline
    console.log(`\n4. Creating career timeline for: ${personName}`);
    const timeline = await linkedInIntegrationService.getCareerTimeline(personName);
    
    if (timeline) {
      console.log('Career Timeline Created:');
      console.log(`- Total Events: ${timeline.events.length}`);
      console.log(`- Total Duration: ${timeline.totalDuration} months`);
      console.log(`- Career Gaps: ${timeline.careerGaps.length}`);
      
      // Show timeline events
      timeline.events.forEach((event, index) => {
        console.log(`  ${index + 1}. ${event.title} at ${event.organization} (${event.type})`);
      });
    } else {
      console.log('No career timeline available');
    }

  } catch (error) {
    console.error('Error in LinkedIn integration example:', error);
  }
}

/**
 * Example: LinkedIn OAuth authentication flow
 */
export async function linkedInAuthExample() {
  try {
    console.log('\n=== LinkedIn Authentication Example ===\n');

    // 1. Check if LinkedIn is configured
    console.log('1. Checking LinkedIn configuration...');
    const isConfigured = linkedInAuthService.isConfigured();
    console.log(`LinkedIn API configured: ${isConfigured}`);

    if (!isConfigured) {
      console.log('LinkedIn API not configured. Please set LINKEDIN_CLIENT_ID and LINKEDIN_CLIENT_SECRET in .env file');
      return;
    }

    // 2. Generate authorization URL
    console.log('\n2. Generating authorization URL...');
    const authUrl = linkedInAuthService.generateAuthUrl('example-state');
    console.log('Authorization URL:', authUrl);
    console.log('User would visit this URL to authorize the application');

    // 3. Simulate token exchange (in real app, this would happen after user authorization)
    console.log('\n3. Token exchange would happen here after user authorization');
    console.log('Example: exchangeCodeForToken(authorizationCode)');

    // 4. Check stored token
    const storedToken = linkedInAuthService.getStoredAccessToken();
    if (storedToken) {
      console.log('\n4. Found stored access token');
      
      // Validate the token
      const isValid = await linkedInAuthService.validateToken(storedToken);
      console.log(`Token is valid: ${isValid}`);
      
      if (isValid) {
        // Set the token in the service
        linkedInService.setAccessToken(storedToken);
        console.log('Token set in LinkedIn service');
      }
    } else {
      console.log('\n4. No stored access token found');
    }

  } catch (error) {
    console.error('Error in LinkedIn auth example:', error);
  }
}

/**
 * Example: LinkedIn service with fallback mechanisms
 */
export async function linkedInFallbackExample() {
  try {
    console.log('\n=== LinkedIn Fallback Example ===\n');

    // 1. Configure integration service to use fallbacks
    console.log('1. Configuring integration service with fallback enabled...');
    linkedInIntegrationService.updateConfig({
      enableFallback: true,
      maxRetries: 2,
      retryDelay: 500
    });

    const config = linkedInIntegrationService.getConfig();
    console.log('Current config:', JSON.stringify(config, null, 2));

    // 2. Try to get data for a person (will use fallback if LinkedIn API fails)
    const personName = 'Jane Smith';
    console.log(`\n2. Getting professional data with fallback for: ${personName}`);
    
    const professionalData = await linkedInIntegrationService.getProfessionalData(personName);
    
    if (professionalData) {
      console.log('Professional Data Retrieved (possibly from fallback):');
      console.log(`- Name: ${professionalData.profile.firstName} ${professionalData.profile.lastName}`);
      console.log(`- Summary: ${professionalData.profile.summary || 'N/A'}`);
      
      // Check if this looks like fallback data
      if (professionalData.profile.id.startsWith('fallback-') || 
          professionalData.profile.id.startsWith('public-')) {
        console.log('- Source: Fallback mechanism');
      } else {
        console.log('- Source: LinkedIn API');
      }
    }

  } catch (error) {
    console.error('Error in LinkedIn fallback example:', error);
  }
}

/**
 * Example: Error handling and edge cases
 */
export async function linkedInErrorHandlingExample() {
  try {
    console.log('\n=== LinkedIn Error Handling Example ===\n');

    // 1. Test with invalid person name
    console.log('1. Testing with invalid person name...');
    const invalidData = await linkedInIntegrationService.getProfessionalData('');
    console.log(`Result for empty name: ${invalidData ? 'Data returned' : 'No data'}`);

    // 2. Test with very long name
    console.log('\n2. Testing with very long name...');
    const longName = 'A'.repeat(100);
    const longNameData = await linkedInIntegrationService.getProfessionalData(longName);
    console.log(`Result for long name: ${longNameData ? 'Data returned' : 'No data'}`);

    // 3. Test service health when API is unavailable
    console.log('\n3. Testing service health...');
    const health = await linkedInIntegrationService.getServiceHealth();
    console.log('Service Health:', JSON.stringify(health, null, 2));

    // 4. Test with special characters in name
    console.log('\n4. Testing with special characters...');
    const specialName = 'José María O\'Connor-Smith';
    const specialData = await linkedInIntegrationService.getProfessionalData(specialName);
    console.log(`Result for special characters: ${specialData ? 'Data returned' : 'No data'}`);

  } catch (error) {
    console.error('Error in LinkedIn error handling example:', error);
  }
}

/**
 * Run all examples
 */
export async function runAllLinkedInExamples() {
  console.log('Running LinkedIn Integration Examples...\n');
  
  await basicLinkedInIntegrationExample();
  await linkedInAuthExample();
  await linkedInFallbackExample();
  await linkedInErrorHandlingExample();
  
  console.log('\n=== All LinkedIn Examples Completed ===');
}

// Export for use in other files
export {
  linkedInIntegrationService,
  linkedInService,
  linkedInAuthService
};

// If this file is run directly, execute the examples
if (require.main === module) {
  runAllLinkedInExamples().catch(console.error);
}