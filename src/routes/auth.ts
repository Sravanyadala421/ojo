import { Router, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import { AuthService } from '../services/AuthService';
import { 
  validateRegistration,
  validateLogin,
  validatePasswordReset,
  validatePasswordResetConfirm,
  authenticate,
  authRateLimit
} from '../middleware/auth';
import { asyncHandler } from '../middleware';

const router = Router();

// Apply rate limiting to auth routes
const loginLimiter = rateLimit(authRateLimit.login);
const registerLimiter = rateLimit(authRateLimit.register);
const passwordResetLimiter = rateLimit(authRateLimit.passwordReset);

/**
 * @route   POST /api/auth/register
 * @desc    Register a new user
 * @access  Public
 */
router.post('/register', 
  registerLimiter,
  validateRegistration,
  asyncHandler(async (req: Request, res: Response) => {
    const { email, username, password, firstName, lastName } = req.body;

    const result = await AuthService.register({
      email,
      username,
      password,
      firstName,
      lastName,
    });

    res.status(201).json({
      status: 'success',
      message: 'User registered successfully. Please check your email for verification.',
      data: {
        user: {
          id: result.user._id,
          email: result.user.email,
          username: result.user.username,
          profile: {
            firstName: result.user.profile.firstName,
            lastName: result.user.profile.lastName,
            displayName: result.user.profile.displayName,
          },
          isVerified: result.user.isVerified,
        },
        // Include verification token in development for testing
        ...(process.env.NODE_ENV === 'development' && {
          verificationToken: result.verificationToken
        })
      },
    });
  })
);

/**
 * @route   POST /api/auth/login
 * @desc    Login user
 * @access  Public
 */
router.post('/login',
  loginLimiter,
  validateLogin,
  asyncHandler(async (req: Request, res: Response) => {
    const { email, password } = req.body;

    const result = await AuthService.login({ email, password });

    res.json({
      status: 'success',
      message: 'Login successful',
      data: result,
    });
  })
);

/**
 * @route   POST /api/auth/verify-email
 * @desc    Verify user email with token
 * @access  Public
 */
router.post('/verify-email',
  asyncHandler(async (req: Request, res: Response) => {
    const { token } = req.body;

    if (!token) {
      return res.status(400).json({
        status: 'fail',
        message: 'Verification token is required',
      });
    }

    const result = await AuthService.verifyEmail({ token });

    res.json({
      status: 'success',
      message: result.message,
    });
  })
);

/**
 * @route   POST /api/auth/resend-verification
 * @desc    Resend email verification
 * @access  Public
 */
router.post('/resend-verification',
  passwordResetLimiter, // Reuse password reset rate limit
  asyncHandler(async (req: Request, res: Response) => {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({
        status: 'fail',
        message: 'Email is required',
      });
    }

    const result = await AuthService.resendEmailVerification(email);

    res.json({
      status: 'success',
      message: result.message,
      // Include verification token in development for testing
      ...(process.env.NODE_ENV === 'development' && result.verificationToken && {
        data: { verificationToken: result.verificationToken }
      })
    });
  })
);

/**
 * @route   POST /api/auth/forgot-password
 * @desc    Request password reset
 * @access  Public
 */
router.post('/forgot-password',
  passwordResetLimiter,
  validatePasswordReset,
  asyncHandler(async (req: Request, res: Response) => {
    const { email } = req.body;

    const result = await AuthService.requestPasswordReset({ email });

    res.json({
      status: 'success',
      message: result.message,
      // Include reset token in development for testing
      ...(process.env.NODE_ENV === 'development' && result.resetToken && {
        data: { resetToken: result.resetToken }
      })
    });
  })
);

/**
 * @route   POST /api/auth/reset-password
 * @desc    Reset password with token
 * @access  Public
 */
router.post('/reset-password',
  validatePasswordResetConfirm,
  asyncHandler(async (req: Request, res: Response) => {
    const { token, newPassword } = req.body;

    const result = await AuthService.resetPassword({ token, newPassword });

    res.json({
      status: 'success',
      message: result.message,
    });
  })
);

/**
 * @route   POST /api/auth/refresh-token
 * @desc    Refresh JWT token
 * @access  Private
 */
router.post('/refresh-token',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.userId!;

    const result = await AuthService.refreshToken(userId);

    res.json({
      status: 'success',
      message: 'Token refreshed successfully',
      data: result,
    });
  })
);

/**
 * @route   GET /api/auth/me
 * @desc    Get current user profile
 * @access  Private
 */
router.get('/me',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const user = req.user!;

    res.json({
      status: 'success',
      data: {
        user: {
          id: user._id,
          email: user.email,
          username: user.username,
          profile: {
            firstName: user.profile.firstName,
            lastName: user.profile.lastName,
            displayName: user.profile.displayName,
            avatar: user.profile.avatar,
            bio: user.profile.bio,
            website: user.profile.website,
            location: user.profile.location,
            occupation: user.profile.occupation,
          },
          isVerified: user.isVerified,
          preferences: user.preferences,
          lastLogin: user.lastLogin,
          createdAt: user.createdAt,
        },
      },
    });
  })
);

/**
 * @route   POST /api/auth/logout
 * @desc    Logout user (client-side token removal)
 * @access  Private
 */
router.post('/logout',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    // In a JWT-based system, logout is typically handled client-side
    // by removing the token. However, we can track the logout event.
    
    const user = req.user!;
    user.lastActivity = new Date();
    await user.save();

    res.json({
      status: 'success',
      message: 'Logout successful. Please remove the token from client storage.',
    });
  })
);

export default router;