import request from 'supertest';
import express from 'express';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import userRoutes from '../routes/user';
import authRoutes from '../routes/auth';
import { applyMiddleware } from '../middleware';
import { User } from '../models/User';
import { SearchHistory } from '../models/SearchHistory';
import { Bookmark } from '../models/Bookmark';

describe('User Management API Endpoints', () => {
  let app: express.Application;
  let mongoServer: MongoMemoryServer;
  let authToken: string;
  let testUser: any;

  beforeAll(async () => {
    // Setup in-memory MongoDB
    mongoServer = await MongoMemoryServer.create();
    const mongoUri = mongoServer.getUri();
    await mongoose.connect(mongoUri);

    // Setup Express app
    app = express();
    applyMiddleware(app);
    app.use('/api/auth', authRoutes);
    app.use('/api/user', userRoutes);
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  beforeEach(async () => {
    // Clear database
    await User.deleteMany({});
    await SearchHistory.deleteMany({});
    await Bookmark.deleteMany({});

    // Create test user and get auth token
    const registerResponse = await request(app)
      .post('/api/auth/register')
      .send({
        email: 'test@example.com',
        username: 'testuser',
        password: 'TestPassword123',
        firstName: 'Test',
        lastName: 'User'
      });

    const loginResponse = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'test@example.com',
        password: 'TestPassword123'
      });

    authToken = loginResponse.body.data.token;
    testUser = loginResponse.body.data.user;
  });

  describe('GET /api/user/profile', () => {
    it('should return user profile when authenticated', async () => {
      const response = await request(app)
        .get('/api/user/profile')
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body.status).toBe('success');
      expect(response.body.data.user).toHaveProperty('id');
      expect(response.body.data.user).toHaveProperty('email', 'test@example.com');
      expect(response.body.data.user).toHaveProperty('username', 'testuser');
    });

    it('should return 401 when not authenticated', async () => {
      await request(app)
        .get('/api/user/profile')
        .expect(401);
    });
  });

  describe('PUT /api/user/profile', () => {
    it('should update user profile when authenticated', async () => {
      const updateData = {
        profile: {
          bio: 'Updated bio',
          location: 'Test City',
          occupation: 'Software Developer'
        },
        preferences: {
          theme: 'dark',
          emailNotifications: false
        }
      };

      const response = await request(app)
        .put('/api/user/profile')
        .set('Authorization', `Bearer ${authToken}`)
        .send(updateData)
        .expect(200);

      expect(response.body.status).toBe('success');
      expect(response.body.data.user.profile.bio).toBe('Updated bio');
      expect(response.body.data.user.profile.location).toBe('Test City');
      expect(response.body.data.user.preferences.theme).toBe('dark');
    });

    it('should return 401 when not authenticated', async () => {
      await request(app)
        .put('/api/user/profile')
        .send({ profile: { bio: 'test' } })
        .expect(401);
    });
  });

  describe('GET /api/user/history', () => {
    it('should return empty history for new user', async () => {
      const response = await request(app)
        .get('/api/user/history')
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body.status).toBe('success');
      expect(response.body.data.history).toHaveLength(0);
      expect(response.body.data.pagination.total).toBe(0);
    });

    it('should return search history when user has searches', async () => {
      // Create test search history
      const user = await User.findById(testUser.id);
      const searchHistory = new SearchHistory({
        userId: user!._id,
        query: 'test search',
        normalizedQuery: 'test search',
        searchType: 'name',
        results: [],
        resultCount: 0,
        searchDuration: 100,
        dataSource: 'cache',
        searchedAt: new Date()
      });
      await searchHistory.save();

      const response = await request(app)
        .get('/api/user/history')
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body.status).toBe('success');
      expect(response.body.data.history).toHaveLength(1);
      expect(response.body.data.history[0].query).toBe('test search');
    });

    it('should return 401 when not authenticated', async () => {
      await request(app)
        .get('/api/user/history')
        .expect(401);
    });
  });

  describe('DELETE /api/user/history/:id', () => {
    it('should delete specific search history entry', async () => {
      // Create test search history
      const user = await User.findById(testUser.id);
      const searchHistory = new SearchHistory({
        userId: user!._id,
        query: 'test search',
        normalizedQuery: 'test search',
        searchType: 'name',
        results: [],
        resultCount: 0,
        searchDuration: 100,
        dataSource: 'cache',
        searchedAt: new Date()
      });
      await searchHistory.save();

      const response = await request(app)
        .delete(`/api/user/history/${searchHistory._id}`)
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body.status).toBe('success');
      expect(response.body.data.deletedId).toBe(searchHistory._id.toString());

      // Verify it's soft deleted
      const deletedHistory = await SearchHistory.findById(searchHistory._id);
      expect(deletedHistory!.isDeleted).toBe(true);
    });

    it('should return 404 for non-existent history entry', async () => {
      const fakeId = new mongoose.Types.ObjectId();
      await request(app)
        .delete(`/api/user/history/${fakeId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .expect(404);
    });
  });

  describe('GET /api/user/bookmarks', () => {
    it('should return empty bookmarks for new user', async () => {
      const response = await request(app)
        .get('/api/user/bookmarks')
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body.status).toBe('success');
      expect(response.body.data.bookmarks).toHaveLength(0);
      expect(response.body.data.pagination.total).toBe(0);
    });

    it('should return bookmarks when user has them', async () => {
      // Create test bookmark
      const user = await User.findById(testUser.id);
      const bookmark = new Bookmark({
        userId: user!._id,
        personId: 'test-person-123',
        personName: 'Test Person',
        personSlug: 'test-person',
        bookmarkedFrom: 'profile'
      });
      await bookmark.save();

      const response = await request(app)
        .get('/api/user/bookmarks')
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body.status).toBe('success');
      expect(response.body.data.bookmarks).toHaveLength(1);
      expect(response.body.data.bookmarks[0].personName).toBe('Test Person');
    });
  });

  describe('POST /api/user/bookmarks', () => {
    it('should create new bookmark', async () => {
      const bookmarkData = {
        personId: 'test-person-123',
        personName: 'Test Person',
        personSlug: 'test-person',
        title: 'My Test Bookmark',
        category: { name: 'Test Category' },
        tags: ['test', 'example'],
        bookmarkedFrom: 'profile'
      };

      const response = await request(app)
        .post('/api/user/bookmarks')
        .set('Authorization', `Bearer ${authToken}`)
        .send(bookmarkData)
        .expect(201);

      expect(response.body.status).toBe('success');
      expect(response.body.data.bookmark.personName).toBe('Test Person');
      expect(response.body.data.bookmark.title).toBe('My Test Bookmark');
    });

    it('should return 409 for duplicate bookmark', async () => {
      const bookmarkData = {
        personId: 'test-person-123',
        personName: 'Test Person',
        personSlug: 'test-person',
        bookmarkedFrom: 'profile'
      };

      // Create first bookmark
      await request(app)
        .post('/api/user/bookmarks')
        .set('Authorization', `Bearer ${authToken}`)
        .send(bookmarkData)
        .expect(201);

      // Try to create duplicate
      await request(app)
        .post('/api/user/bookmarks')
        .set('Authorization', `Bearer ${authToken}`)
        .send(bookmarkData)
        .expect(409);
    });

    it('should return 400 for missing required fields', async () => {
      await request(app)
        .post('/api/user/bookmarks')
        .set('Authorization', `Bearer ${authToken}`)
        .send({ personName: 'Test Person' }) // Missing personId and personSlug
        .expect(400);
    });
  });
});