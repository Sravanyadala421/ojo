import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { User, IUser } from '../models/User';
import config from '../config';
import { EmailService } from './EmailService';
import { 
  ValidationError, 
  UnauthorizedError, 
  NotFoundError, 
  ConflictError 
} from '../utils/errors';

export interface RegisterData {
  email: string;
  username: string;
  password: string;
  firstName?: string;
  lastName?: string;
}

export interface LoginData {
  email: string;
  password: string;
}

export interface AuthResponse {
  user: {
    id: string;
    email: string;
    username: string;
    profile: {
      firstName?: string | undefined;
      lastName?: string | undefined;
      displayName?: string | undefined;
    };
    isVerified: boolean;
  };
  token: string;
  expiresIn: string;
}

export interface PasswordResetData {
  email: string;
}

export interface PasswordResetConfirmData {
  token: string;
  newPassword: string;
}

export interface EmailVerificationData {
  token: string;
}

export class AuthService {
  /**
   * Register a new user
   */
  public static async register(data: RegisterData): Promise<{ user: IUser; verificationToken: string }> {
    const { email, username, password, firstName, lastName } = data;

    // Validate input
    if (!email || !username || !password) {
      throw new ValidationError('Email, username, and password are required');
    }

    if (password.length < 8) {
      throw new ValidationError('Password must be at least 8 characters long');
    }

    // Check if user already exists
    const existingUser = await User.findOne({
      $or: [
        { email: email.toLowerCase() },
        { username }
      ]
    });

    if (existingUser) {
      if (existingUser.email === email.toLowerCase()) {
        throw new ConflictError('Email already registered');
      }
      if (existingUser.username === username) {
        throw new ConflictError('Username already taken');
      }
    }

    // Create new user
    const user = new User({
      email: email.toLowerCase(),
      username,
      password,
      profile: {
        firstName,
        lastName,
      },
      isActive: true,
      isVerified: false,
    });

    // Generate email verification token
    const verificationToken = user.generateEmailVerificationToken();

    // Save user
    await user.save();

    // Send verification email
    try {
      await EmailService.sendVerificationEmail({
        email: user.email,
        username: user.username,
        verificationToken,
      });
    } catch (error) {
      console.error('Failed to send verification email:', error);
      // Don't fail registration if email sending fails
    }

    return { user, verificationToken };
  }

  /**
   * Login user
   */
  public static async login(data: LoginData): Promise<AuthResponse> {
    const { email, password } = data;

    // Validate input
    if (!email || !password) {
      throw new ValidationError('Email and password are required');
    }

    // Find user and include password for comparison
    const user = await User.findOne({ 
      email: email.toLowerCase(), 
      isActive: true 
    }).select('+password');

    if (!user) {
      throw new UnauthorizedError('Invalid email or password');
    }

    // Check if account is locked
    if (user.isLocked()) {
      throw new UnauthorizedError('Account is temporarily locked due to too many failed login attempts');
    }

    // Compare password
    const isPasswordValid = await user.comparePassword(password);

    if (!isPasswordValid) {
      // Increment login attempts
      await user.incrementLoginAttempts();
      throw new UnauthorizedError('Invalid email or password');
    }

    // Reset login attempts on successful login
    await user.resetLoginAttempts();

    // Update last login
    user.lastLogin = new Date();
    user.lastActivity = new Date();
    await user.save();

    // Generate JWT token
    const token = this.generateToken((user._id as any).toString());

    return {
      user: {
        id: (user._id as any).toString(),
        email: user.email,
        username: user.username,
        profile: {
          firstName: user.profile.firstName,
          lastName: user.profile.lastName,
          displayName: user.profile.displayName,
        },
        isVerified: user.isVerified,
      },
      token,
      expiresIn: config.security.jwtExpiresIn,
    };
  }

  /**
   * Verify email with token
   */
  public static async verifyEmail(data: EmailVerificationData): Promise<{ message: string }> {
    const { token } = data;

    if (!token) {
      throw new ValidationError('Verification token is required');
    }

    // Hash the token to match stored version
    const hashedToken = crypto
      .createHash('sha256')
      .update(token)
      .digest('hex');

    // Find user with valid verification token
    const user = await User.findOne({
      emailVerificationToken: hashedToken,
      emailVerificationExpires: { $gt: new Date() },
      isActive: true,
    });

    if (!user) {
      throw new UnauthorizedError('Invalid or expired verification token');
    }

    // Update user verification status
    user.isVerified = true;
    user.emailVerificationToken = undefined as any;
    user.emailVerificationExpires = undefined as any;
    await user.save();

    // Send welcome email
    try {
      await EmailService.sendWelcomeEmail(user.email, user.username);
    } catch (error) {
      console.error('Failed to send welcome email:', error);
      // Don't fail verification if welcome email fails
    }

    return { message: 'Email verified successfully' };
  }

  /**
   * Request password reset
   */
  public static async requestPasswordReset(data: PasswordResetData): Promise<{ message: string; resetToken?: string }> {
    const { email } = data;

    if (!email) {
      throw new ValidationError('Email is required');
    }

    // Find user
    const user = await User.findOne({ 
      email: email.toLowerCase(), 
      isActive: true 
    });

    if (!user) {
      // Don't reveal if email exists or not for security
      return { message: 'If the email exists, a password reset link has been sent' };
    }

    // Generate password reset token
    const resetToken = user.generatePasswordResetToken();
    await user.save();

    // Send password reset email
    try {
      await EmailService.sendPasswordResetEmail({
        email: user.email,
        username: user.username,
        resetToken,
      });
    } catch (error) {
      console.error('Failed to send password reset email:', error);
      // Don't fail the request if email sending fails
    }

    // In development, return the token for testing
    const response: { message: string; resetToken?: string } = {
      message: 'Password reset link has been sent to your email'
    };

    if (config.server.nodeEnv === 'development') {
      response.resetToken = resetToken;
    }

    return response;
  }

  /**
   * Reset password with token
   */
  public static async resetPassword(data: PasswordResetConfirmData): Promise<{ message: string }> {
    const { token, newPassword } = data;

    if (!token || !newPassword) {
      throw new ValidationError('Token and new password are required');
    }

    if (newPassword.length < 8) {
      throw new ValidationError('Password must be at least 8 characters long');
    }

    // Hash the token to match stored version
    const hashedToken = crypto
      .createHash('sha256')
      .update(token)
      .digest('hex');

    // Find user with valid reset token
    const user = await User.findOne({
      passwordResetToken: hashedToken,
      passwordResetExpires: { $gt: new Date() },
      isActive: true,
    });

    if (!user) {
      throw new UnauthorizedError('Invalid or expired reset token');
    }

    // Update password
    user.password = newPassword;
    user.passwordResetToken = undefined as any;
    user.passwordResetExpires = undefined as any;
    
    // Reset login attempts if any
    user.loginAttempts = 0;
    user.lockUntil = undefined as any;

    await user.save();

    return { message: 'Password reset successfully' };
  }

  /**
   * Resend email verification
   */
  public static async resendEmailVerification(email: string): Promise<{ message: string; verificationToken?: string }> {
    if (!email) {
      throw new ValidationError('Email is required');
    }

    // Find user
    const user = await User.findOne({ 
      email: email.toLowerCase(), 
      isActive: true 
    });

    if (!user) {
      // Don't reveal if email exists or not for security
      return { message: 'If the email exists and is not verified, a verification link has been sent' };
    }

    if (user.isVerified) {
      return { message: 'Email is already verified' };
    }

    // Generate new verification token
    const verificationToken = user.generateEmailVerificationToken();
    await user.save();

    // Send verification email
    try {
      await EmailService.sendVerificationEmail({
        email: user.email,
        username: user.username,
        verificationToken,
      });
    } catch (error) {
      console.error('Failed to send verification email:', error);
      // Don't fail the request if email sending fails
    }

    // In development, return the token for testing
    const response: { message: string; verificationToken?: string } = {
      message: 'Verification link has been sent to your email'
    };

    if (config.server.nodeEnv === 'development') {
      response.verificationToken = verificationToken;
    }

    return response;
  }

  /**
   * Generate JWT token
   */
  private static generateToken(userId: string): string {
    return jwt.sign(
      { userId },
      config.security.jwtSecret,
      { expiresIn: config.security.jwtExpiresIn } as any
    );
  }

  /**
   * Verify JWT token
   */
  public static verifyToken(token: string): { userId: string } {
    try {
      const decoded = jwt.verify(token, config.security.jwtSecret) as { userId: string };
      return decoded;
    } catch (error) {
      throw new UnauthorizedError('Invalid or expired token');
    }
  }

  /**
   * Get user by ID (for middleware)
   */
  public static async getUserById(userId: string): Promise<IUser> {
    const user = await User.findById(userId).select('-password');
    
    if (!user || !user.isActive) {
      throw new NotFoundError('User not found');
    }

    return user;
  }

  /**
   * Refresh token (generate new token for existing user)
   */
  public static async refreshToken(userId: string): Promise<{ token: string; expiresIn: string }> {
    // Verify user still exists and is active
    const user = await User.findById(userId).select('_id isActive');
    
    if (!user || !user.isActive) {
      throw new UnauthorizedError('User not found or inactive');
    }

    // Generate new token
    const token = this.generateToken(userId);

    return {
      token,
      expiresIn: config.security.jwtExpiresIn,
    };
  }
}