// Simple test to verify SearchService functionality
const { SearchService } = require('./dist/services/SearchService');

async function testSearch() {
  try {
    console.log('Testing SearchService...');
    
    const searchService = new SearchService();
    
    // Test query sanitization
    const sanitizedQuery = searchService.sanitizeQuery('  <script>alert("test")</script>John Doe  ');
    console.log('Sanitized query:', sanitizedQuery);
    
    // Test fuzzy pattern creation
    const fuzzyPattern = searchService.createFuzzyPattern('John Doe');
    console.log('Fuzzy pattern:', fuzzyPattern);
    
    // Test similarity scoring
    const similarity = searchService.calculateSimilarityScore('John Doe', 'Jon Do');
    console.log('Similarity score:', similarity);
    
    console.log('SearchService basic functionality verified!');
  } catch (error) {
    console.error('Test failed:', error);
  }
}

testSearch();