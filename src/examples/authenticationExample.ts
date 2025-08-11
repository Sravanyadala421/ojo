import { AuthService } from '../services/AuthService';
import { User } from '../models/User';
import database from '../config/database';

/**
 * Example demonstrating the authentication system
 */
export class AuthenticationExample {
  /**
   * Initialize database connection
   */
  static async initialize(): Promise<void> {
    try {
      await database.connect();
      console.log('✅ Database connected for authentication example');
    } catch (error) {
      console.error('❌ Database connection failed:', error);
      throw error;
    }
  }

  /**
   * Demonstrate user registration flow
   */
  static async demonstrateRegistration(): Promise<void> {
    console.log('\n🔐 === User Registration Example ===');

    try {
      // Register a new user
      const registrationData = {
        email: 'demo@example.com',
        username: 'demouser',
        password: 'SecurePassword123',
        firstName: 'Demo',
        lastName: 'User',
      };

      console.log('📝 Registering user:', {
        email: registrationData.email,
        username: registrationData.username,
      });

      const result = await AuthService.register(registrationData);

      console.log('✅ User registered successfully:');
      console.log('   - User ID:', result.user._id);
      console.log('   - Email:', result.user.email);
      console.log('   - Username:', result.user.username);
      console.log('   - Verified:', result.user.isVerified);
      console.log('   - Verification Token:', result.verificationToken);

      return;
    } catch (error: any) {
      console.log('❌ Registration failed:', error.message);
    }
  }

  /**
   * Demonstrate email verification flow
   */
  static async demonstrateEmailVerification(): Promise<void> {
    console.log('\n📧 === Email Verification Example ===');

    try {
      // Find the demo user
      const user = await User.findOne({ email: 'demo@example.com' });
      if (!user) {
        console.log('❌ Demo user not found. Please run registration first.');
        return;
      }

      // Generate verification token
      const verificationToken = user.generateEmailVerificationToken();
      await user.save();

      console.log('🔑 Generated verification token:', verificationToken);

      // Verify email
      const result = await AuthService.verifyEmail({ token: verificationToken });

      console.log('✅ Email verified successfully:', result.message);

      // Check user status
      const verifiedUser = await User.findById(user._id);
      console.log('   - User verified status:', verifiedUser?.isVerified);

    } catch (error: any) {
      console.log('❌ Email verification failed:', error.message);
    }
  }

  /**
   * Demonstrate login flow
   */
  static async demonstrateLogin(): Promise<string | undefined> {
    console.log('\n🔑 === User Login Example ===');

    try {
      const loginData = {
        email: 'demo@example.com',
        password: 'SecurePassword123',
      };

      console.log('🔐 Attempting login for:', loginData.email);

      const result = await AuthService.login(loginData);

      console.log('✅ Login successful:');
      console.log('   - User ID:', result.user.id);
      console.log('   - Email:', result.user.email);
      console.log('   - Username:', result.user.username);
      console.log('   - Token:', result.token.substring(0, 20) + '...');
      console.log('   - Expires In:', result.expiresIn);

      return result.token;
    } catch (error: any) {
      console.log('❌ Login failed:', error.message);
    }
  }

  /**
   * Demonstrate token verification
   */
  static async demonstrateTokenVerification(token: string): Promise<void> {
    console.log('\n🔍 === Token Verification Example ===');

    try {
      console.log('🔑 Verifying token:', token.substring(0, 20) + '...');

      const decoded = AuthService.verifyToken(token);
      console.log('✅ Token verified successfully:');
      console.log('   - User ID:', decoded.userId);

      // Get user details
      const user = await AuthService.getUserById(decoded.userId);
      console.log('   - User Email:', user.email);
      console.log('   - User Username:', user.username);

    } catch (error: any) {
      console.log('❌ Token verification failed:', error.message);
    }
  }

  /**
   * Demonstrate password reset flow
   */
  static async demonstratePasswordReset(): Promise<void> {
    console.log('\n🔄 === Password Reset Example ===');

    try {
      // Request password reset
      console.log('📧 Requesting password reset for: demo@example.com');

      const resetResult = await AuthService.requestPasswordReset({
        email: 'demo@example.com',
      });

      console.log('✅ Password reset requested:', resetResult.message);

      // In development, we get the reset token
      if (resetResult.resetToken) {
        console.log('🔑 Reset token:', resetResult.resetToken);

        // Reset password
        const newPassword = 'NewSecurePassword123';
        const confirmResult = await AuthService.resetPassword({
          token: resetResult.resetToken,
          newPassword,
        });

        console.log('✅ Password reset successful:', confirmResult.message);

        // Try login with new password
        console.log('🔐 Testing login with new password...');
        const loginResult = await AuthService.login({
          email: 'demo@example.com',
          password: newPassword,
        });

        console.log('✅ Login with new password successful!');
      }

    } catch (error: any) {
      console.log('❌ Password reset failed:', error.message);
    }
  }

  /**
   * Demonstrate failed login attempts and account locking
   */
  static async demonstrateAccountLocking(): Promise<void> {
    console.log('\n🔒 === Account Locking Example ===');

    try {
      const email = 'demo@example.com';
      const wrongPassword = 'WrongPassword123';

      console.log('🔐 Attempting login with wrong password 5 times...');

      // Attempt login with wrong password multiple times
      for (let i = 1; i <= 6; i++) {
        try {
          await AuthService.login({ email, password: wrongPassword });
        } catch (error: any) {
          console.log(`   Attempt ${i}: ${error.message}`);
        }
      }

      // Check if account is locked
      const user = await User.findOne({ email });
      if (user && user.isLocked()) {
        console.log('🔒 Account is now locked due to failed attempts');
        console.log('   - Lock until:', user.lockUntil);
        console.log('   - Login attempts:', user.loginAttempts);
      }

    } catch (error: any) {
      console.log('❌ Account locking demonstration failed:', error.message);
    }
  }

  /**
   * Clean up demo data
   */
  static async cleanup(): Promise<void> {
    console.log('\n🧹 === Cleaning up demo data ===');

    try {
      await User.deleteOne({ email: 'demo@example.com' });
      console.log('✅ Demo user deleted');
    } catch (error: any) {
      console.log('❌ Cleanup failed:', error.message);
    }
  }

  /**
   * Run all authentication examples
   */
  static async runAllExamples(): Promise<void> {
    console.log('🚀 Starting Authentication System Examples\n');

    try {
      await this.initialize();

      // Clean up any existing demo data
      await this.cleanup();

      // Run examples in sequence
      await this.demonstrateRegistration();
      await this.demonstrateEmailVerification();
      
      const token = await this.demonstrateLogin();
      if (token) {
        await this.demonstrateTokenVerification(token);
      }

      await this.demonstratePasswordReset();
      await this.demonstrateAccountLocking();

      // Clean up
      await this.cleanup();

      console.log('\n✅ All authentication examples completed successfully!');

    } catch (error) {
      console.error('\n❌ Authentication examples failed:', error);
    } finally {
      await database.disconnect();
      console.log('🔌 Database disconnected');
    }
  }
}

// Run examples if this file is executed directly
if (require.main === module) {
  AuthenticationExample.runAllExamples().catch(console.error);
}