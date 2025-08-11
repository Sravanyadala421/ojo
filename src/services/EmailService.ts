import config from '../config';

export interface EmailOptions {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export interface VerificationEmailData {
  email: string;
  username: string;
  verificationToken: string;
}

export interface PasswordResetEmailData {
  email: string;
  username: string;
  resetToken: string;
}

export class EmailService {
  /**
   * Send email (mock implementation for now)
   * In production, integrate with services like SendGrid, AWS SES, etc.
   */
  private static async sendEmail(options: EmailOptions): Promise<void> {
    // Mock email sending for development
    if (config.server.nodeEnv === 'development') {
      console.log('\n📧 Email would be sent:');
      console.log(`To: ${options.to}`);
      console.log(`Subject: ${options.subject}`);
      console.log(`Text: ${options.text}`);
      if (options.html) {
        console.log(`HTML: ${options.html}`);
      }
      console.log('---\n');
      return;
    }

    // TODO: Implement actual email sending in production
    // Example with SendGrid:
    /*
    const sgMail = require('@sendgrid/mail');
    sgMail.setApiKey(process.env.SENDGRID_API_KEY);
    
    const msg = {
      to: options.to,
      from: process.env.FROM_EMAIL,
      subject: options.subject,
      text: options.text,
      html: options.html,
    };
    
    await sgMail.send(msg);
    */
    
    throw new Error('Email service not configured for production');
  }

  /**
   * Send email verification email
   */
  public static async sendVerificationEmail(data: VerificationEmailData): Promise<void> {
    const { email, username, verificationToken } = data;
    
    const verificationUrl = `${process.env.FRONTEND_URL || 'http://localhost:3000'}/verify-email?token=${verificationToken}`;
    
    const subject = 'Verify Your Email - KnowIt';
    
    const text = `
Hello ${username},

Thank you for registering with KnowIt! Please verify your email address by clicking the link below:

${verificationUrl}

This link will expire in 24 hours.

If you didn't create an account with us, please ignore this email.

Best regards,
The KnowIt Team
    `.trim();

    const html = `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <title>Verify Your Email</title>
    <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background-color: #007bff; color: white; padding: 20px; text-align: center; }
        .content { padding: 20px; background-color: #f9f9f9; }
        .button { display: inline-block; padding: 12px 24px; background-color: #007bff; color: white; text-decoration: none; border-radius: 4px; margin: 20px 0; }
        .footer { padding: 20px; text-align: center; color: #666; font-size: 14px; }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>Welcome to KnowIt!</h1>
        </div>
        <div class="content">
            <h2>Hello ${username},</h2>
            <p>Thank you for registering with KnowIt! Please verify your email address by clicking the button below:</p>
            <p style="text-align: center;">
                <a href="${verificationUrl}" class="button">Verify Email Address</a>
            </p>
            <p>Or copy and paste this link into your browser:</p>
            <p style="word-break: break-all; color: #007bff;">${verificationUrl}</p>
            <p><strong>This link will expire in 24 hours.</strong></p>
            <p>If you didn't create an account with us, please ignore this email.</p>
        </div>
        <div class="footer">
            <p>Best regards,<br>The KnowIt Team</p>
        </div>
    </div>
</body>
</html>
    `.trim();

    await this.sendEmail({
      to: email,
      subject,
      text,
      html,
    });
  }

  /**
   * Send password reset email
   */
  public static async sendPasswordResetEmail(data: PasswordResetEmailData): Promise<void> {
    const { email, username, resetToken } = data;
    
    const resetUrl = `${process.env.FRONTEND_URL || 'http://localhost:3000'}/reset-password?token=${resetToken}`;
    
    const subject = 'Password Reset Request - KnowIt';
    
    const text = `
Hello ${username},

You requested a password reset for your KnowIt account. Click the link below to reset your password:

${resetUrl}

This link will expire in 10 minutes for security reasons.

If you didn't request a password reset, please ignore this email. Your password will remain unchanged.

Best regards,
The KnowIt Team
    `.trim();

    const html = `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <title>Password Reset Request</title>
    <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background-color: #dc3545; color: white; padding: 20px; text-align: center; }
        .content { padding: 20px; background-color: #f9f9f9; }
        .button { display: inline-block; padding: 12px 24px; background-color: #dc3545; color: white; text-decoration: none; border-radius: 4px; margin: 20px 0; }
        .footer { padding: 20px; text-align: center; color: #666; font-size: 14px; }
        .warning { background-color: #fff3cd; border: 1px solid #ffeaa7; padding: 15px; border-radius: 4px; margin: 15px 0; }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>Password Reset Request</h1>
        </div>
        <div class="content">
            <h2>Hello ${username},</h2>
            <p>You requested a password reset for your KnowIt account. Click the button below to reset your password:</p>
            <p style="text-align: center;">
                <a href="${resetUrl}" class="button">Reset Password</a>
            </p>
            <p>Or copy and paste this link into your browser:</p>
            <p style="word-break: break-all; color: #dc3545;">${resetUrl}</p>
            <div class="warning">
                <strong>⚠️ Security Notice:</strong> This link will expire in 10 minutes for security reasons.
            </div>
            <p>If you didn't request a password reset, please ignore this email. Your password will remain unchanged.</p>
        </div>
        <div class="footer">
            <p>Best regards,<br>The KnowIt Team</p>
        </div>
    </div>
</body>
</html>
    `.trim();

    await this.sendEmail({
      to: email,
      subject,
      text,
      html,
    });
  }

  /**
   * Send welcome email after successful verification
   */
  public static async sendWelcomeEmail(email: string, username: string): Promise<void> {
    const subject = 'Welcome to KnowIt!';
    
    const text = `
Hello ${username},

Welcome to KnowIt! Your email has been successfully verified and your account is now active.

You can now start exploring comprehensive biographical information about notable individuals with our evidence-first approach.

Features you can now access:
- Search for biographical information
- Save bookmarks of interesting profiles
- View your search history
- Access detailed career timelines and achievements

If you have any questions or need assistance, please don't hesitate to contact our support team.

Happy exploring!

Best regards,
The KnowIt Team
    `.trim();

    const html = `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <title>Welcome to KnowIt!</title>
    <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background-color: #28a745; color: white; padding: 20px; text-align: center; }
        .content { padding: 20px; background-color: #f9f9f9; }
        .features { background-color: white; padding: 15px; border-radius: 4px; margin: 15px 0; }
        .features ul { margin: 0; padding-left: 20px; }
        .footer { padding: 20px; text-align: center; color: #666; font-size: 14px; }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>🎉 Welcome to KnowIt!</h1>
        </div>
        <div class="content">
            <h2>Hello ${username},</h2>
            <p>Welcome to KnowIt! Your email has been successfully verified and your account is now active.</p>
            <p>You can now start exploring comprehensive biographical information about notable individuals with our evidence-first approach.</p>
            
            <div class="features">
                <h3>Features you can now access:</h3>
                <ul>
                    <li>Search for biographical information</li>
                    <li>Save bookmarks of interesting profiles</li>
                    <li>View your search history</li>
                    <li>Access detailed career timelines and achievements</li>
                </ul>
            </div>
            
            <p>If you have any questions or need assistance, please don't hesitate to contact our support team.</p>
            <p><strong>Happy exploring!</strong></p>
        </div>
        <div class="footer">
            <p>Best regards,<br>The KnowIt Team</p>
        </div>
    </div>
</body>
</html>
    `.trim();

    await this.sendEmail({
      to: email,
      subject,
      text,
      html,
    });
  }
}