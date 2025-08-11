import { Request, Response, NextFunction } from 'express';
import { 
  authenticate, 
  optionalAuthenticate, 
  requireVerifiedEmail,
  validateRegistration,
  validateLogin 
} from '../middleware/auth';
import { AuthService } from '../services/AuthService';
import { UnauthorizedError } from '../utils/errors';

// Mock AuthService
jest.mock('../services/AuthService');
const mockAuthService = AuthService as jest.Mocked<typeof AuthService>;

describe('Authentication Middleware', () => {
  let mockRequest: Partial<Request>;
  let mockResponse: Partial<Response>;
  let mockNext: NextFunction;

  beforeEach(() => {
    mockRequest = {
      headers: {},
    };
    mockResponse = {};
    mockNext = jest.fn();
    jest.clearAllMocks();
  });

  describe('authenticate', () => {
    it('should authenticate user with valid token', async () => {
      const mockUser = {
        _id: 'user123',
        email: 'test@example.com',
        lastActivity: new Date(),
        save: jest.fn().mockResolvedValue(true),
      };

      mockRequest.headers = {
        authorization: 'Bearer valid-token',
      };

      mockAuthService.verifyToken.mockReturnValue({ userId: 'user123' });
      mockAuthService.getUserById.mockResolvedValue(mockUser as any);

      await authenticate(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockAuthService.verifyToken).toHaveBeenCalledWith('valid-token');
      expect(mockAuthService.getUserById).toHaveBeenCalledWith('user123');
      expect(mockRequest.user).toBe(mockUser);
      expect(mockRequest.userId).toBe('user123');
      expect(mockUser.save).toHaveBeenCalled();
      expect(mockNext).toHaveBeenCalledWith();
    });

    it('should call next with error for missing authorization header', async () => {
      await authenticate(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockNext).toHaveBeenCalledWith(expect.any(UnauthorizedError));
    });

    it('should call next with error for invalid authorization format', async () => {
      mockRequest.headers = {
        authorization: 'Invalid format',
      };

      await authenticate(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockNext).toHaveBeenCalledWith(expect.any(UnauthorizedError));
    });

    it('should call next with error for invalid token', async () => {
      mockRequest.headers = {
        authorization: 'Bearer invalid-token',
      };

      mockAuthService.verifyToken.mockImplementation(() => {
        throw new UnauthorizedError('Invalid token');
      });

      await authenticate(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockNext).toHaveBeenCalledWith(expect.any(UnauthorizedError));
    });
  });

  describe('optionalAuthenticate', () => {
    it('should authenticate user with valid token', async () => {
      const mockUser = {
        _id: 'user123',
        email: 'test@example.com',
        lastActivity: new Date(),
        save: jest.fn().mockResolvedValue(true),
      };

      mockRequest.headers = {
        authorization: 'Bearer valid-token',
      };

      mockAuthService.verifyToken.mockReturnValue({ userId: 'user123' });
      mockAuthService.getUserById.mockResolvedValue(mockUser as any);

      await optionalAuthenticate(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockRequest.user).toBe(mockUser);
      expect(mockRequest.userId).toBe('user123');
      expect(mockNext).toHaveBeenCalledWith();
    });

    it('should continue without authentication for missing token', async () => {
      await optionalAuthenticate(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockRequest.user).toBeUndefined();
      expect(mockRequest.userId).toBeUndefined();
      expect(mockNext).toHaveBeenCalledWith();
    });

    it('should continue without authentication for invalid token', async () => {
      mockRequest.headers = {
        authorization: 'Bearer invalid-token',
      };

      mockAuthService.verifyToken.mockImplementation(() => {
        throw new UnauthorizedError('Invalid token');
      });

      await optionalAuthenticate(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockRequest.user).toBeUndefined();
      expect(mockRequest.userId).toBeUndefined();
      expect(mockNext).toHaveBeenCalledWith();
    });
  });

  describe('requireVerifiedEmail', () => {
    it('should continue for verified user', () => {
      mockRequest.user = {
        isVerified: true,
      } as any;

      requireVerifiedEmail(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockNext).toHaveBeenCalledWith();
    });

    it('should call next with error for unverified user', () => {
      mockRequest.user = {
        isVerified: false,
      } as any;

      requireVerifiedEmail(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockNext).toHaveBeenCalledWith(expect.any(UnauthorizedError));
    });

    it('should call next with error for missing user', () => {
      requireVerifiedEmail(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockNext).toHaveBeenCalledWith(expect.any(UnauthorizedError));
    });
  });

  describe('validateRegistration', () => {
    let mockRes: any;

    beforeEach(() => {
      mockRes = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn(),
      };
    });

    it('should continue for valid registration data', () => {
      mockRequest.body = {
        email: 'test@example.com',
        username: 'testuser',
        password: 'Password123',
      };

      validateRegistration(mockRequest as Request, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith();
    });

    it('should return validation errors for invalid data', () => {
      mockRequest.body = {
        email: 'invalid-email',
        username: 'ab', // too short
        password: '123', // too short and weak
      };

      validateRegistration(mockRequest as Request, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        status: 'fail',
        message: 'Validation failed',
        errors: expect.arrayContaining([
          'Please enter a valid email address',
          'Username must be between 3 and 30 characters',
          'Password must be at least 8 characters long',
          'Password must contain at least one lowercase letter, one uppercase letter, and one number',
        ]),
      });
    });

    it('should return errors for missing required fields', () => {
      mockRequest.body = {};

      validateRegistration(mockRequest as Request, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        status: 'fail',
        message: 'Validation failed',
        errors: expect.arrayContaining([
          'Email is required',
          'Username is required',
          'Password is required',
        ]),
      });
    });
  });

  describe('validateLogin', () => {
    let mockRes: any;

    beforeEach(() => {
      mockRes = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn(),
      };
    });

    it('should continue for valid login data', () => {
      mockRequest.body = {
        email: 'test@example.com',
        password: 'password',
      };

      validateLogin(mockRequest as Request, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith();
    });

    it('should return validation errors for missing data', () => {
      mockRequest.body = {};

      validateLogin(mockRequest as Request, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        status: 'fail',
        message: 'Validation failed',
        errors: expect.arrayContaining([
          'Email is required',
          'Password is required',
        ]),
      });
    });
  });
});