// MongoDB initialization script for development
db = db.getSiblingDB('knowit-app');

// Create collections with basic indexes
db.createCollection('users');
db.createCollection('persons');
db.createCollection('search_history');
db.createCollection('bookmarks');

// Create indexes for better performance
db.users.createIndex({ email: 1 }, { unique: true });
db.users.createIndex({ createdAt: 1 });

db.persons.createIndex({ name: 1 });
db.persons.createIndex({ 'biographical.birth_date': 1 });
db.persons.createIndex({ 'career.company': 1 });
db.persons.createIndex({ updatedAt: 1 });

db.search_history.createIndex({ userId: 1, searchDate: -1 });
db.search_history.createIndex({ searchTerm: 1 });

db.bookmarks.createIndex({ userId: 1, createdAt: -1 });
db.bookmarks.createIndex({ personId: 1 });

print('✅ KnowIt database initialized successfully');
print('📊 Collections created: users, persons, search_history, bookmarks');
print('🔍 Indexes created for optimal query performance');