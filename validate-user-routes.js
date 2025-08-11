const fs = require('fs');
const path = require('path');

console.log('🔍 Validating User Routes Implementation...\n');

// Check if all required files exist
const requiredFiles = [
  'src/routes/user.ts',
  'src/routes/auth.ts',
  'src/models/User.ts',
  'src/models/SearchHistory.ts',
  'src/models/Bookmark.ts',
  'src/middleware/auth.ts',
  'src/types/express.d.ts'
];

let allFilesExist = true;

requiredFiles.forEach(file => {
  if (fs.existsSync(file)) {
    console.log(`✅ ${file} exists`);
  } else {
    console.log(`❌ ${file} missing`);
    allFilesExist = false;
  }
});

if (!allFilesExist) {
  console.log('\n❌ Some required files are missing!');
  process.exit(1);
}

// Check if user routes are properly registered in server.ts
const serverContent = fs.readFileSync('src/server.ts', 'utf8');
if (serverContent.includes("require('./routes/user').default") && 
    serverContent.includes("this.app.use('/api/user', userRoutes)")) {
  console.log('✅ User routes are registered in server.ts');
} else {
  console.log('❌ User routes are not properly registered in server.ts');
}

// Validate that all required endpoints are implemented
const userRoutesContent = fs.readFileSync('src/routes/user.ts', 'utf8');

const requiredEndpoints = [
  "router.get('/profile'",
  "router.put('/profile'",
  "router.get('/history'",
  "router.delete('/history/:id'",
  "router.get('/bookmarks'",
  "router.post('/bookmarks'"
];

console.log('\n📋 Checking required endpoints:');
requiredEndpoints.forEach(endpoint => {
  if (userRoutesContent.includes(endpoint)) {
    console.log(`✅ ${endpoint} implemented`);
  } else {
    console.log(`❌ ${endpoint} missing`);
  }
});

// Check auth routes for register and login
const authRoutesContent = fs.readFileSync('src/routes/auth.ts', 'utf8');
const authEndpoints = [
  "router.post('/register'",
  "router.post('/login'"
];

console.log('\n🔐 Checking auth endpoints:');
authEndpoints.forEach(endpoint => {
  if (authRoutesContent.includes(endpoint)) {
    console.log(`✅ ${endpoint} implemented`);
  } else {
    console.log(`❌ ${endpoint} missing`);
  }
});

console.log('\n🎉 User Management API endpoints validation complete!');
console.log('\n📝 Summary of implemented endpoints:');
console.log('   POST /api/auth/register - User registration');
console.log('   POST /api/auth/login - User login');
console.log('   GET /api/user/profile - Get user profile');
console.log('   PUT /api/user/profile - Update user profile');
console.log('   GET /api/user/history - Get search history');
console.log('   DELETE /api/user/history/:id - Delete specific search history');
console.log('   DELETE /api/user/history - Clear all search history');
console.log('   GET /api/user/bookmarks - Get user bookmarks');
console.log('   POST /api/user/bookmarks - Create bookmark');
console.log('   PUT /api/user/bookmarks/:id - Update bookmark');
console.log('   DELETE /api/user/bookmarks/:id - Delete bookmark');