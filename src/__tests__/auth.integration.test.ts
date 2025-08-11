import request from 'supertest';
import express from 'express';
import { User } from '../models/User';
import { AuthService } from '../services/AuthService';
import { EmailService } from '../services/EmailService';
import authRoutes from '../routes/auth';
import { applyMiddleware } from '../middleware';

// Mock EmailService
jest.mock('../services/EmailService');
const mockEmailService = EmailService as jest.Mocked<typeof EmailService>;

// Create test app
const createTestApp = () => {
  const app = express();
  applyMiddleware(app);
  app.use('/api/auth', authRoutes);
  return app;
};

describe('Authentication Routes Integration', () => {
  let app: express.Application;

  beforeAll(() => {
    app = createTestApp();
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockEmailService.sendVerificationEmail.mockResolvedValue();
    mockEmailService.sendPasswordResetEmail.mockResolvedValue();
    mockEmailService.sendWelcomeEmail.mockResolvedValue();
  });

  describe('POST /api/auth/register', () => {
    const validRegistrationData = {
      email: 'test@example.com',
      username: 'testuser',
      password: 'Password123',
      firstName: 'Test',
      lastName: 'User',
    };

    it('should register a new user successfully', async () => {
      // Mock User.findOne to return null (user doesn't exist)
      jest.spyOn(User, 'findOne').mockResolvedValue(null);

      // Mock user instance
      const mockUserInstance = {
        _id: 'user123',
        email: 'test@example.com',
        username: 'testuser',
        profile: {
          firstName: 'Test',
          lastName: 'User',
          displayName: 'Test User',
        },
        isVerified: false,
        generateEmailVerificationToken: jest.fn().mockReturnValue('verification-token'),
        save: jest.fn().mockResolvedValue(true),
      };

      // Mock User constructor
      jest.spyOn(User.prototype, 'save').mockResolvedValue(mockUserInstance as any);
      jest.spyOn(User.prototype, 'generateEmailVerificationToken').mockReturnValue('verification-token');

      const response = await request(app)
        .post('/api/auth/register')
        .send(validRegistrationData)
        .expect(201);

      expect(response.body.status).toBe('success');
      expect(response.body.message).toContain('registered successfully');
      expect(response.body.data.user.email).toBe('test@example.com');
      expect(response.body.data.user.username).toBe('testuser');
    });

    it('should return validation errors for invalid data', async () => {
      const response = await request(app)
        .post('/api/auth/register')
        .send({
          email: 'invalid-email',
          username: 'ab', // too short
          password: '123', // too short
        })
        .expect(400);

      expect(response.body.status).toBe('fail');
      expect(response.body.errors).toBeInstanceOf(Array);
      expect(response.body.errors.length).toBeGreaterThan(0);
    });

    it('should return error for missing required fields', async () => {
      const response = await request(app)
        .post('/api/auth/register')
        .send({})
        .expect(400);

      expect(response.body.status).toBe('fail');
      expect(response.body.errors).toContain('Email is required');
      expect(response.body.errors).toContain('Username is required');
      expect(response.body.errors).toContain('Password is required');
    });
  });

  describe('POST /api/auth/login', () => {
    const validLoginData = {
      email: 'test@example.com',
      password: 'Password123',
    };

    it('should login user successfully', async () => {
      // Mock successful login
      const mockAuthResponse = {
        user: {
          id: 'user123',
          email: 'test@example.com',
          username: 'testuser',
          profile: {
            firstName: 'Test',
            lastName: 'User',
            displayName: 'Test User',
          },
          isVerified: true,
        },
        token: 'jwt-token',
        expiresIn: '7d',
      };

      jest.spyOn(AuthService, 'login').mockResolvedValue(mockAuthResponse);

      const response = await request(app)
        .post('/api/auth/login')
        .send(validLoginData)
        .expect(200);

      expect(response.body.status).toBe('success');
      expect(response.body.message).toBe('Login successful');
      expect(response.body.data.token).toBe('jwt-token');
      expect(response.body.data.user.email).toBe('test@example.com');
    });

    it('should return validation errors for missing credentials', async () => {
      const response = await request(app)
        .post('/api/auth/login')
        .send({})
        .expect(400);

      expect(response.body.status).toBe('fail');
      expect(response.body.errors).toContain('Email is required');
      expect(response.body.errors).toContain('Password is required');
    });

    it('should handle authentication errors', async () => {
      jest.spyOn(AuthService, 'login').mockRejectedValue(
        new Error('Invalid email or password')
      );

      const response = await request(app)
        .post('/api/auth/login')
        .send(validLoginData)
        .expect(500);

      expect(response.body.status).toBe('error');
    });
  });

  describe('POST /api/auth/verify-email', () => {
    it('should verify email successfully', async () => {
      jest.spyOn(AuthService, 'verifyEmail').mockResolvedValue({
        message: 'Email verified successfully',
      });

      const response = await request(app)
        .post('/api/auth/verify-email')
        .send({ token: 'valid-token' })
        .expect(200);

      expect(response.body.status).toBe('success');
      expect(response.body.message).toBe('Email verified successfully');
    });

    it('should return error for missing token', async () => {
      const response = await request(app)
        .post('/api/auth/verify-email')
        .send({})
        .expect(400);

      expect(response.body.status).toBe('fail');
      expect(response.body.message).toBe('Verification token is required');
    });
  });

  describe('POST /api/auth/forgot-password', () => {
    it('should request password reset successfully', async () => {
      jest.spyOn(AuthService, 'requestPasswordReset').mockResolvedValue({
        message: 'Password reset link has been sent to your email',
      });

      const response = await request(app)
        .post('/api/auth/forgot-password')
        .send({ email: 'test@example.com' })
        .expect(200);

      expect(response.body.status).toBe('success');
      expect(response.body.message).toContain('Password reset link');
    });

    it('should return error for missing email', async () => {
      const response = await request(app)
        .post('/api/auth/forgot-password')
        .send({})
        .expect(400);

      expect(response.body.status).toBe('fail');
      expect(response.body.message).toBe('Email is required');
    });
  });

  describe('POST /api/auth/reset-password', () => {
    it('should reset password successfully', async () => {
      jest.spyOn(AuthService, 'resetPassword').mockResolvedValue({
        message: 'Password reset successfully',
      });

      const response = await request(app)
        .post('/api/auth/reset-password')
        .send({
          token: 'valid-reset-token',
          newPassword: 'NewPassword123',
        })
        .expect(200);

      expect(response.body.status).toBe('success');
      expect(response.body.message).toBe('Password reset successfully');
    });

    it('should return validation errors for invalid data', async () => {
      const response = await request(app)
        .post('/api/auth/reset-password')
        .send({
          token: '',
          newPassword: '123', // too short
        })
        .expect(400);

      expect(response.body.status).toBe('fail');
      expect(response.body.errors).toBeInstanceOf(Array);
    });
  });

  describe('GET /api/auth/me', () => {
    it('should return user profile for authenticated user', async () => {
      const mockUser = {
        _id: 'user123',
        email: 'test@example.com',
        username: 'testuser',
        profile: {
          firstName: 'Test',
          lastName: 'User',
          displayName: 'Test User',
        },
        isVerified: true,
        preferences: {},
        lastLogin: new Date(),
        createdAt: new Date(),
      };

      // Mock authentication middleware
      jest.spyOn(AuthService, 'verifyToken').mockReturnValue({ userId: 'user123' });
      jest.spyOn(AuthService, 'getUserById').mockResolvedValue(mockUser as any);

      const response = await request(app)
        .get('/api/auth/me')
        .set('Authorization', 'Bearer valid-token')
        .expect(200);

      expect(response.body.status).toBe('success');
      expect(response.body.data.user.email).toBe('test@example.com');
      expect(response.body.data.user.username).toBe('testuser');
    });

    it('should return error for missing token', async () => {
      const response = await request(app)
        .get('/api/auth/me')
        .expect(401);

      expect(response.body.status).toBe('error');
    });
  });

  describe('POST /api/auth/refresh-token', () => {
    it('should refresh token successfully', async () => {
      const mockUser = {
        _id: 'user123',
        isActive: true,
      };

      jest.spyOn(AuthService, 'verifyToken').mockReturnValue({ userId: 'user123' });
      jest.spyOn(AuthService, 'getUserById').mockResolvedValue(mockUser as any);
      jest.spyOn(AuthService, 'refreshToken').mockResolvedValue({
        token: 'new-jwt-token',
        expiresIn: '7d',
      });

      const response = await request(app)
        .post('/api/auth/refresh-token')
        .set('Authorization', 'Bearer valid-token')
        .expect(200);

      expect(response.body.status).toBe('success');
      expect(response.body.message).toBe('Token refreshed successfully');
      expect(response.body.data.token).toBe('new-jwt-token');
    });
  });

  describe('POST /api/auth/logout', () => {
    it('should logout user successfully', async () => {
      const mockUser = {
        _id: 'user123',
        lastActivity: new Date(),
        save: jest.fn().mockResolvedValue(true),
      };

      jest.spyOn(AuthService, 'verifyToken').mockReturnValue({ userId: 'user123' });
      jest.spyOn(AuthService, 'getUserById').mockResolvedValue(mockUser as any);

      const response = await request(app)
        .post('/api/auth/logout')
        .set('Authorization', 'Bearer valid-token')
        .expect(200);

      expect(response.body.status).toBe('success');
      expect(response.body.message).toContain('Logout successful');
    });
  });
});