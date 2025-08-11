const axios = require('axios');

// Test configuration
const BASE_URL = 'http://localhost:3000';
const TEST_USER = {
  email: 'test@example.com',
  username: 'testuser',
  password: 'TestPassword123',
  firstName: 'Test',
  lastName: 'User'
};

let authToken = '';
let userId = '';

async function testUserEndpoints() {
  console.log('🧪 Testing User Management API Endpoints\n');

  try {
    // 1. Register a test user
    console.log('1. Testing user registration...');
    const registerResponse = await axios.post(`${BASE_URL}/api/auth/register`, TEST_USER);
    console.log('✅ Registration successful');
    
    // 2. Login to get auth token
    console.log('2. Testing user login...');
    const loginResponse = await axios.post(`${BASE_URL}/api/auth/login`, {
      email: TEST_USER.email,
      password: TEST_USER.password
    });
    authToken = loginResponse.data.data.token;
    userId = loginResponse.data.data.user.id;
    console.log('✅ Login successful, token obtained');

    // Set up auth headers for subsequent requests
    const authHeaders = {
      'Authorization': `Bearer ${authToken}`,
      'Content-Type': 'application/json'
    };

    // 3. Test GET /api/user/profile
    console.log('3. Testing GET /api/user/profile...');
    const profileResponse = await axios.get(`${BASE_URL}/api/user/profile`, {
      headers: authHeaders
    });
    console.log('✅ Profile retrieval successful');
    console.log('   Profile data:', {
      id: profileResponse.data.data.user.id,
      email: profileResponse.data.data.user.email,
      username: profileResponse.data.data.user.username
    });

    // 4. Test PUT /api/user/profile
    console.log('4. Testing PUT /api/user/profile...');
    const updateData = {
      profile: {
        bio: 'Updated bio for testing',
        location: 'Test City',
        occupation: 'Software Tester'
      },
      preferences: {
        theme: 'dark',
        language: 'en',
        emailNotifications: false
      }
    };
    const updateResponse = await axios.put(`${BASE_URL}/api/user/profile`, updateData, {
      headers: authHeaders
    });
    console.log('✅ Profile update successful');
    console.log('   Updated bio:', updateResponse.data.data.user.profile.bio);

    // 5. Test GET /api/user/history (should be empty initially)
    console.log('5. Testing GET /api/user/history...');
    const historyResponse = await axios.get(`${BASE_URL}/api/user/history`, {
      headers: authHeaders
    });
    console.log('✅ Search history retrieval successful');
    console.log('   History count:', historyResponse.data.data.history.length);

    // 6. Test GET /api/user/bookmarks (should be empty initially)
    console.log('6. Testing GET /api/user/bookmarks...');
    const bookmarksResponse = await axios.get(`${BASE_URL}/api/user/bookmarks`, {
      headers: authHeaders
    });
    console.log('✅ Bookmarks retrieval successful');
    console.log('   Bookmarks count:', bookmarksResponse.data.data.bookmarks.length);

    // 7. Test POST /api/user/bookmarks
    console.log('7. Testing POST /api/user/bookmarks...');
    const bookmarkData = {
      personId: 'test-person-123',
      personName: 'Test Person',
      personSlug: 'test-person',
      title: 'My Test Bookmark',
      category: { name: 'Test Category', color: '#FF5733' },
      tags: ['test', 'example'],
      notes: 'This is a test bookmark',
      bookmarkedFrom: 'profile'
    };
    const createBookmarkResponse = await axios.post(`${BASE_URL}/api/user/bookmarks`, bookmarkData, {
      headers: authHeaders
    });
    const bookmarkId = createBookmarkResponse.data.data.bookmark.id;
    console.log('✅ Bookmark creation successful');
    console.log('   Bookmark ID:', bookmarkId);

    // 8. Test PUT /api/user/bookmarks/:id
    console.log('8. Testing PUT /api/user/bookmarks/:id...');
    const updateBookmarkData = {
      title: 'Updated Test Bookmark',
      isFavorite: true,
      tags: ['test', 'example', 'updated']
    };
    const updateBookmarkResponse = await axios.put(`${BASE_URL}/api/user/bookmarks/${bookmarkId}`, updateBookmarkData, {
      headers: authHeaders
    });
    console.log('✅ Bookmark update successful');
    console.log('   Updated title:', updateBookmarkResponse.data.data.bookmark.title);

    // 9. Test DELETE /api/user/bookmarks/:id
    console.log('9. Testing DELETE /api/user/bookmarks/:id...');
    const deleteBookmarkResponse = await axios.delete(`${BASE_URL}/api/user/bookmarks/${bookmarkId}`, {
      headers: authHeaders
    });
    console.log('✅ Bookmark deletion successful');

    console.log('\n🎉 All user management endpoints tested successfully!');

  } catch (error) {
    console.error('❌ Test failed:', error.response?.data || error.message);
    if (error.response?.status) {
      console.error('   Status:', error.response.status);
    }
  }
}

// Run the tests
testUserEndpoints();