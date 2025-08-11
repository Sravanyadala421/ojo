import { Request, Response, NextFunction } from 'express';
import { AuthService } from '../services/AuthService';
import { UnauthorizedError } from '../utils/errors';
import { IUser } from '../models/User';



/**
 * JWT Authentication middleware
 * Verifies JWT token and attaches user to request
 */
export const authenticate = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    // Get token from Authorization header
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedError('Access token required');
    }

    const token = authHeader.substring(7); // Remove 'Bearer ' prefix

    if (!token) {
      throw new UnauthorizedError('Access token required');
    }

    // Verify token
    const decoded = AuthService.verifyToken(token);
    
    // Get user from database
    const user = await AuthService.getUserById(decoded.userId);
    
    // Attach user to request
    req.user = user;
    req.userId = (user._id as any).toString();

    // Update last activity
    user.lastActivity = new Date();
    await user.save();

    next();
  } catch (error) {
    next(error);
  }
};

/**
 * Optional authentication middleware
 * Attaches user to request if token is provided, but doesn't require it
 */
export const optionalAuthenticate = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const authHeader = req.headers.authorization;
    
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.substring(7);
      
      if (token) {
        try {
          const decoded = AuthService.verifyToken(token);
          const user = await AuthService.getUserById(decoded.userId);
          
          req.user = user;
          req.userId = (user._id as any).toString();

          // Update last activity
          user.lastActivity = new Date();
          await user.save();
        } catch (error) {
          // Ignore token errors for optional auth
          // User will remain undefined
        }
      }
    }

    next();
  } catch (error) {
    next(error);
  }
};

/**
 * Require verified email middleware
 * Must be used after authenticate middleware
 */
export const requireVerifiedEmail = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  if (!req.user) {
    return next(new UnauthorizedError('Authentication required'));
  }

  if (!req.user.isVerified) {
    return next(new UnauthorizedError('Email verification required'));
  }

  next();
};

/**
 * Require admin role middleware
 * Must be used after authenticate middleware
 */
export const requireAdmin = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  if (!req.user) {
    return next(new UnauthorizedError('Authentication required'));
  }

  // Check if user has admin role (you can extend User model to include roles)
  // For now, we'll check if user is an admin based on email or other criteria
  const adminEmails = process.env.ADMIN_EMAILS?.split(',') || [];
  
  if (!adminEmails.includes(req.user.email)) {
    return next(new UnauthorizedError('Admin access required'));
  }

  next();
};

/**
 * Rate limiting for authentication endpoints
 */
export const authRateLimit = {
  // Stricter rate limiting for login attempts
  login: {
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 5, // 5 attempts per window
    message: {
      error: 'Too many login attempts, please try again later',
      retryAfter: 15 * 60, // 15 minutes in seconds
    },
    standardHeaders: true,
    legacyHeaders: false,
  },
  
  // Rate limiting for registration
  register: {
    windowMs: 60 * 60 * 1000, // 1 hour
    max: 3, // 3 registrations per hour per IP
    message: {
      error: 'Too many registration attempts, please try again later',
      retryAfter: 60 * 60, // 1 hour in seconds
    },
    standardHeaders: true,
    legacyHeaders: false,
  },
  
  // Rate limiting for password reset requests
  passwordReset: {
    windowMs: 60 * 60 * 1000, // 1 hour
    max: 3, // 3 password reset requests per hour per IP
    message: {
      error: 'Too many password reset attempts, please try again later',
      retryAfter: 60 * 60, // 1 hour in seconds
    },
    standardHeaders: true,
    legacyHeaders: false,
  },
};

/**
 * Validate request body middleware
 */
export const validateRegistration = (
  req: Request,
  res: Response,
  next: NextFunction
): void | Response => {
  const { email, username, password } = req.body;
  
  const errors: string[] = [];
  
  // Email validation
  if (!email) {
    errors.push('Email is required');
  } else if (!/^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/.test(email)) {
    errors.push('Please enter a valid email address');
  }
  
  // Username validation
  if (!username) {
    errors.push('Username is required');
  } else if (username.length < 3 || username.length > 30) {
    errors.push('Username must be between 3 and 30 characters');
  } else if (!/^[a-zA-Z0-9_-]+$/.test(username)) {
    errors.push('Username can only contain letters, numbers, underscores, and hyphens');
  }
  
  // Password validation
  if (!password) {
    errors.push('Password is required');
  } else if (password.length < 8) {
    errors.push('Password must be at least 8 characters long');
  } else if (!/(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/.test(password)) {
    errors.push('Password must contain at least one lowercase letter, one uppercase letter, and one number');
  }
  
  if (errors.length > 0) {
    return res.status(400).json({
      status: 'fail',
      message: 'Validation failed',
      errors,
    });
  }
  
  next();
};

/**
 * Validate login request middleware
 */
export const validateLogin = (
  req: Request,
  res: Response,
  next: NextFunction
): void | Response => {
  const { email, password } = req.body;
  
  const errors: string[] = [];
  
  if (!email) {
    errors.push('Email is required');
  }
  
  if (!password) {
    errors.push('Password is required');
  }
  
  if (errors.length > 0) {
    return res.status(400).json({
      status: 'fail',
      message: 'Validation failed',
      errors,
    });
  }
  
  next();
};

/**
 * Validate password reset request middleware
 */
export const validatePasswordReset = (
  req: Request,
  res: Response,
  next: NextFunction
): void | Response => {
  const { email } = req.body;
  
  if (!email) {
    return res.status(400).json({
      status: 'fail',
      message: 'Email is required',
    });
  }
  
  next();
};

/**
 * Validate password reset confirmation middleware
 */
export const validatePasswordResetConfirm = (
  req: Request,
  res: Response,
  next: NextFunction
): void | Response => {
  const { token, newPassword } = req.body;
  
  const errors: string[] = [];
  
  if (!token) {
    errors.push('Reset token is required');
  }
  
  if (!newPassword) {
    errors.push('New password is required');
  } else if (newPassword.length < 8) {
    errors.push('Password must be at least 8 characters long');
  } else if (!/(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/.test(newPassword)) {
    errors.push('Password must contain at least one lowercase letter, one uppercase letter, and one number');
  }
  
  if (errors.length > 0) {
    return res.status(400).json({
      status: 'fail',
      message: 'Validation failed',
      errors,
    });
  }
  
  next();
};