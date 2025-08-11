import { AuthService } from '../services/AuthService';
import { User } from '../models/User';
import { EmailService } from '../services/EmailService';
import { 
  ValidationError, 
  UnauthorizedError, 
  ConflictError 
} from '../utils/errors';

// Mock EmailService
jest.mock('../services/EmailService');
const mockEmailService = EmailService as jest.Mocked<typeof EmailService>;

// Mock User model
jest.mock('../models/User');
const mockUser = User as jest.Mocked<typeof User>;

describe('AuthService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('register', () => {
    const validRegisterData = {
      email: 'test@example.com',
      username: 'testuser',
      password: 'Password123',
      firstName: 'Test',
      lastName: 'User',
    };

    it('should register a new user successfully', async () => {
      // Mock User.findOne to return null (user doesn't exist)
      mockUser.findOne.mockResolvedValue(null);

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
      (mockUser as any).mockImplementation(() => mockUserInstance);

      // Mock EmailService
      mockEmailService.sendVerificationEmail.mockResolvedValue();

      const result = await AuthService.register(validRegisterData);

      expect(result.user).toBe(mockUserInstance);
      expect(result.verificationToken).toBe('verification-token');
      expect(mockUserInstance.generateEmailVerificationToken).toHaveBeenCalled();
      expect(mockUserInstance.save).toHaveBeenCalled();
      expect(mockEmailService.sendVerificationEmail).toHaveBeenCalledWith({
        email: 'test@example.com',
        username: 'testuser',
        verificationToken: 'verification-token',
      });
    });

    it('should throw ValidationError for missing required fields', async () => {
      await expect(
        AuthService.register({ email: '', username: '', password: '' })
      ).rejects.toThrow(ValidationError);
    });

    it('should throw ValidationError for short password', async () => {
      await expect(
        AuthService.register({
          ...validRegisterData,
          password: '123',
        })
      ).rejects.toThrow(ValidationError);
    });

    it('should throw ConflictError for existing email', async () => {
      mockUser.findOne.mockResolvedValue({
        email: 'test@example.com',
      } as any);

      await expect(
        AuthService.register(validRegisterData)
      ).rejects.toThrow(ConflictError);
    });

    it('should throw ConflictError for existing username', async () => {
      mockUser.findOne.mockResolvedValue({
        username: 'testuser',
      } as any);

      await expect(
        AuthService.register(validRegisterData)
      ).rejects.toThrow(ConflictError);
    });
  });

  describe('login', () => {
    const validLoginData = {
      email: 'test@example.com',
      password: 'Password123',
    };

    it('should login user successfully', async () => {
      const mockUserInstance = {
        _id: 'user123',
        email: 'test@example.com',
        username: 'testuser',
        profile: {
          firstName: 'Test',
          lastName: 'User',
          displayName: 'Test User',
        },
        isVerified: true,
        isLocked: jest.fn().mockReturnValue(false),
        comparePassword: jest.fn().mockResolvedValue(true),
        resetLoginAttempts: jest.fn().mockResolvedValue(true),
        save: jest.fn().mockResolvedValue(true),
      };

      mockUser.findOne.mockReturnValue({
        select: jest.fn().mockResolvedValue(mockUserInstance),
      } as any);

      const result = await AuthService.login(validLoginData);

      expect(result.user.email).toBe('test@example.com');
      expect(result.token).toBeDefined();
      expect(result.expiresIn).toBeDefined();
      expect(mockUserInstance.comparePassword).toHaveBeenCalledWith('Password123');
      expect(mockUserInstance.resetLoginAttempts).toHaveBeenCalled();
    });

    it('should throw ValidationError for missing credentials', async () => {
      await expect(
        AuthService.login({ email: '', password: '' })
      ).rejects.toThrow(ValidationError);
    });

    it('should throw UnauthorizedError for non-existent user', async () => {
      mockUser.findOne.mockReturnValue({
        select: jest.fn().mockResolvedValue(null),
      } as any);

      await expect(
        AuthService.login(validLoginData)
      ).rejects.toThrow(UnauthorizedError);
    });

    it('should throw UnauthorizedError for locked account', async () => {
      const mockUserInstance = {
        isLocked: jest.fn().mockReturnValue(true),
      };

      mockUser.findOne.mockReturnValue({
        select: jest.fn().mockResolvedValue(mockUserInstance),
      } as any);

      await expect(
        AuthService.login(validLoginData)
      ).rejects.toThrow(UnauthorizedError);
    });

    it('should throw UnauthorizedError for invalid password', async () => {
      const mockUserInstance = {
        isLocked: jest.fn().mockReturnValue(false),
        comparePassword: jest.fn().mockResolvedValue(false),
        incrementLoginAttempts: jest.fn().mockResolvedValue(true),
      };

      mockUser.findOne.mockReturnValue({
        select: jest.fn().mockResolvedValue(mockUserInstance),
      } as any);

      await expect(
        AuthService.login(validLoginData)
      ).rejects.toThrow(UnauthorizedError);

      expect(mockUserInstance.incrementLoginAttempts).toHaveBeenCalled();
    });
  });

  describe('verifyEmail', () => {
    it('should verify email successfully', async () => {
      const mockUserInstance = {
        isVerified: false,
        emailVerificationToken: undefined,
        emailVerificationExpires: undefined,
        email: 'test@example.com',
        username: 'testuser',
        save: jest.fn().mockResolvedValue(true),
      };

      mockUser.findOne.mockResolvedValue(mockUserInstance as any);
      mockEmailService.sendWelcomeEmail.mockResolvedValue();

      const result = await AuthService.verifyEmail({ token: 'valid-token' });

      expect(result.message).toBe('Email verified successfully');
      expect(mockUserInstance.isVerified).toBe(true);
      expect(mockUserInstance.save).toHaveBeenCalled();
      expect(mockEmailService.sendWelcomeEmail).toHaveBeenCalledWith(
        'test@example.com',
        'testuser'
      );
    });

    it('should throw ValidationError for missing token', async () => {
      await expect(
        AuthService.verifyEmail({ token: '' })
      ).rejects.toThrow(ValidationError);
    });

    it('should throw UnauthorizedError for invalid token', async () => {
      mockUser.findOne.mockResolvedValue(null);

      await expect(
        AuthService.verifyEmail({ token: 'invalid-token' })
      ).rejects.toThrow(UnauthorizedError);
    });
  });

  describe('requestPasswordReset', () => {
    it('should request password reset successfully', async () => {
      const mockUserInstance = {
        email: 'test@example.com',
        username: 'testuser',
        generatePasswordResetToken: jest.fn().mockReturnValue('reset-token'),
        save: jest.fn().mockResolvedValue(true),
      };

      mockUser.findOne.mockResolvedValue(mockUserInstance as any);
      mockEmailService.sendPasswordResetEmail.mockResolvedValue();

      const result = await AuthService.requestPasswordReset({ email: 'test@example.com' });

      expect(result.message).toBe('Password reset link has been sent to your email');
      expect(mockUserInstance.generatePasswordResetToken).toHaveBeenCalled();
      expect(mockUserInstance.save).toHaveBeenCalled();
      expect(mockEmailService.sendPasswordResetEmail).toHaveBeenCalledWith({
        email: 'test@example.com',
        username: 'testuser',
        resetToken: 'reset-token',
      });
    });

    it('should return success message even for non-existent email', async () => {
      mockUser.findOne.mockResolvedValue(null);

      const result = await AuthService.requestPasswordReset({ email: 'nonexistent@example.com' });

      expect(result.message).toBe('If the email exists, a password reset link has been sent');
    });
  });

  describe('resetPassword', () => {
    it('should reset password successfully', async () => {
      const mockUserInstance = {
        password: 'old-password',
        passwordResetToken: undefined,
        passwordResetExpires: undefined,
        loginAttempts: 5,
        lockUntil: new Date(),
        save: jest.fn().mockResolvedValue(true),
      };

      mockUser.findOne.mockResolvedValue(mockUserInstance as any);

      const result = await AuthService.resetPassword({
        token: 'valid-reset-token',
        newPassword: 'NewPassword123',
      });

      expect(result.message).toBe('Password reset successfully');
      expect(mockUserInstance.password).toBe('NewPassword123');
      expect(mockUserInstance.passwordResetToken).toBeUndefined();
      expect(mockUserInstance.passwordResetExpires).toBeUndefined();
      expect(mockUserInstance.loginAttempts).toBe(0);
      expect(mockUserInstance.lockUntil).toBeUndefined();
      expect(mockUserInstance.save).toHaveBeenCalled();
    });

    it('should throw ValidationError for missing data', async () => {
      await expect(
        AuthService.resetPassword({ token: '', newPassword: '' })
      ).rejects.toThrow(ValidationError);
    });

    it('should throw ValidationError for short password', async () => {
      await expect(
        AuthService.resetPassword({ token: 'token', newPassword: '123' })
      ).rejects.toThrow(ValidationError);
    });

    it('should throw UnauthorizedError for invalid token', async () => {
      mockUser.findOne.mockResolvedValue(null);

      await expect(
        AuthService.resetPassword({
          token: 'invalid-token',
          newPassword: 'NewPassword123',
        })
      ).rejects.toThrow(UnauthorizedError);
    });
  });

  describe('verifyToken', () => {
    it('should verify valid token', () => {
      // Mock jwt.verify
      const jwt = require('jsonwebtoken');
      jest.spyOn(jwt, 'verify').mockReturnValue({ userId: 'user123' });

      const result = AuthService.verifyToken('valid-token');

      expect(result.userId).toBe('user123');
    });

    it('should throw UnauthorizedError for invalid token', () => {
      const jwt = require('jsonwebtoken');
      jest.spyOn(jwt, 'verify').mockImplementation(() => {
        throw new Error('Invalid token');
      });

      expect(() => AuthService.verifyToken('invalid-token')).toThrow(UnauthorizedError);
    });
  });
});