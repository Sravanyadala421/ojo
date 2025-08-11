import mongoose, { Schema, Document } from 'mongoose';
import bcrypt from 'bcryptjs';

// User preferences sub-schema
interface IUserPreferences {
  theme: 'light' | 'dark' | 'auto';
  language: string;
  timezone: string;
  emailNotifications: boolean;
  searchHistoryEnabled: boolean;
  publicProfile: boolean;
  dataRetentionDays: number;
  displaySettings: {
    showBiographical: boolean;
    showEducation: boolean;
    showCareer: boolean;
    showAchievements: boolean;
    timelineView: 'chronological' | 'categorical';
    resultsPerPage: number;
  };
}

// User settings sub-schema
interface IUserSettings {
  twoFactorEnabled: boolean;
  loginNotifications: boolean;
  sessionTimeout: number; // in minutes
  allowedIPs: string[];
  apiAccessEnabled: boolean;
  apiRateLimit: number;
}

// Main User interface
export interface IUser extends Document {
  // Authentication fields
  email: string;
  username: string;
  password: string;
  
  // Profile information
  profile: {
    firstName?: string;
    lastName?: string;
    displayName?: string;
    avatar?: string;
    bio?: string;
    website?: string;
    location?: string;
    occupation?: string;
  };
  
  // User preferences and settings
  preferences: IUserPreferences;
  settings: IUserSettings;
  
  // Account status
  isActive: boolean;
  isVerified: boolean;
  emailVerificationToken?: string;
  emailVerificationExpires?: Date;
  
  // Password reset
  passwordResetToken?: string;
  passwordResetExpires?: Date;
  
  // Security
  lastLogin?: Date;
  loginAttempts: number;
  lockUntil?: Date;
  
  // Usage statistics
  searchCount: number;
  bookmarkCount: number;
  lastActivity?: Date;
  
  // Relationships
  bookmarks: mongoose.Types.ObjectId[];
  searchHistory: mongoose.Types.ObjectId[];
  
  // Metadata
  createdAt: Date;
  updatedAt: Date;
  
  // Instance methods
  comparePassword(candidatePassword: string): Promise<boolean>;
  generatePasswordResetToken(): string;
  generateEmailVerificationToken(): string;
  isLocked(): boolean;
  incrementLoginAttempts(): Promise<void>;
  resetLoginAttempts(): Promise<void>;
}

// User preferences sub-schema
const UserPreferencesSchema = new Schema<IUserPreferences>({
  theme: { 
    type: String, 
    enum: ['light', 'dark', 'auto'], 
    default: 'auto' 
  },
  language: { type: String, default: 'en' },
  timezone: { type: String, default: 'UTC' },
  emailNotifications: { type: Boolean, default: true },
  searchHistoryEnabled: { type: Boolean, default: true },
  publicProfile: { type: Boolean, default: false },
  dataRetentionDays: { type: Number, default: 365, min: 30, max: 3650 },
  displaySettings: {
    showBiographical: { type: Boolean, default: true },
    showEducation: { type: Boolean, default: true },
    showCareer: { type: Boolean, default: true },
    showAchievements: { type: Boolean, default: true },
    timelineView: { 
      type: String, 
      enum: ['chronological', 'categorical'], 
      default: 'chronological' 
    },
    resultsPerPage: { type: Number, default: 10, min: 5, max: 50 }
  }
}, { _id: false });

// User settings sub-schema
const UserSettingsSchema = new Schema<IUserSettings>({
  twoFactorEnabled: { type: Boolean, default: false },
  loginNotifications: { type: Boolean, default: true },
  sessionTimeout: { type: Number, default: 480, min: 30, max: 1440 }, // 8 hours default
  allowedIPs: [{ type: String }],
  apiAccessEnabled: { type: Boolean, default: false },
  apiRateLimit: { type: Number, default: 100, min: 10, max: 1000 }
}, { _id: false });

// Main User schema
const UserSchema = new Schema<IUser>({
  // Authentication fields
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
    match: [/^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/, 'Please enter a valid email']
  },
  username: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    minlength: 3,
    maxlength: 30,
    match: [/^[a-zA-Z0-9_-]+$/, 'Username can only contain letters, numbers, underscores, and hyphens']
  },
  password: {
    type: String,
    required: true,
    minlength: 8,
    select: false // Don't include password in queries by default
  },
  
  // Profile information
  profile: {
    firstName: { type: String, trim: true, maxlength: 50 },
    lastName: { type: String, trim: true, maxlength: 50 },
    displayName: { type: String, trim: true, maxlength: 100 },
    avatar: { type: String, trim: true },
    bio: { type: String, trim: true, maxlength: 500 },
    website: { type: String, trim: true },
    location: { type: String, trim: true, maxlength: 100 },
    occupation: { type: String, trim: true, maxlength: 100 }
  },
  
  // User preferences and settings
  preferences: { type: UserPreferencesSchema, default: () => ({}) },
  settings: { type: UserSettingsSchema, default: () => ({}) },
  
  // Account status
  isActive: { type: Boolean, default: true },
  isVerified: { type: Boolean, default: false },
  emailVerificationToken: { type: String, select: false },
  emailVerificationExpires: { type: Date, select: false },
  
  // Password reset
  passwordResetToken: { type: String, select: false },
  passwordResetExpires: { type: Date, select: false },
  
  // Security
  lastLogin: { type: Date },
  loginAttempts: { type: Number, default: 0 },
  lockUntil: { type: Date },
  
  // Usage statistics
  searchCount: { type: Number, default: 0, min: 0 },
  bookmarkCount: { type: Number, default: 0, min: 0 },
  lastActivity: { type: Date },
  
  // Relationships
  bookmarks: [{ type: Schema.Types.ObjectId, ref: 'Bookmark' }],
  searchHistory: [{ type: Schema.Types.ObjectId, ref: 'SearchHistory' }]
}, {
  timestamps: true,
  collection: 'users'
});

// Indexes for performance
UserSchema.index({ email: 1 });
UserSchema.index({ username: 1 });
UserSchema.index({ isActive: 1, isVerified: 1 });
UserSchema.index({ lastLogin: -1 });
UserSchema.index({ createdAt: -1 });
UserSchema.index({ emailVerificationToken: 1 });
UserSchema.index({ passwordResetToken: 1 });

// Virtual for full name
UserSchema.virtual('profile.fullName').get(function() {
  if (this.profile.firstName && this.profile.lastName) {
    return `${this.profile.firstName} ${this.profile.lastName}`;
  }
  return this.profile.displayName || this.username;
});

// Virtual for account lock status
UserSchema.virtual('isAccountLocked').get(function() {
  return !!(this.lockUntil && this.lockUntil > new Date());
});

// Pre-save middleware for password hashing
UserSchema.pre('save', async function(next) {
  // Only hash password if it's been modified
  if (!this.isModified('password')) return next();
  
  try {
    // Hash password with cost of 12
    const salt = await bcrypt.genSalt(12);
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (error) {
    next(error as Error);
  }
});

// Pre-save middleware for display name
UserSchema.pre('save', function(next) {
  // Set display name if not provided
  if (!this.profile.displayName) {
    if (this.profile.firstName && this.profile.lastName) {
      this.profile.displayName = `${this.profile.firstName} ${this.profile.lastName}`;
    } else {
      this.profile.displayName = this.username;
    }
  }
  next();
});

// Instance method to compare password
UserSchema.methods.comparePassword = async function(candidatePassword: string): Promise<boolean> {
  try {
    return await bcrypt.compare(candidatePassword, this.password);
  } catch (error) {
    throw new Error('Password comparison failed');
  }
};

// Instance method to generate password reset token
UserSchema.methods.generatePasswordResetToken = function(): string {
  const resetToken = require('crypto').randomBytes(32).toString('hex');
  
  this.passwordResetToken = require('crypto')
    .createHash('sha256')
    .update(resetToken)
    .digest('hex');
  
  this.passwordResetExpires = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes
  
  return resetToken;
};

// Instance method to generate email verification token
UserSchema.methods.generateEmailVerificationToken = function(): string {
  const verificationToken = require('crypto').randomBytes(32).toString('hex');
  
  this.emailVerificationToken = require('crypto')
    .createHash('sha256')
    .update(verificationToken)
    .digest('hex');
  
  this.emailVerificationExpires = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours
  
  return verificationToken;
};

// Instance method to check if account is locked
UserSchema.methods.isLocked = function(): boolean {
  return !!(this.lockUntil && this.lockUntil > new Date());
};

// Instance method to increment login attempts
UserSchema.methods.incrementLoginAttempts = async function(): Promise<void> {
  // If we have a previous lock that has expired, restart at 1
  if (this.lockUntil && this.lockUntil < new Date()) {
    return this.updateOne({
      $unset: { lockUntil: 1 },
      $set: { loginAttempts: 1 }
    });
  }
  
  const updates: any = { $inc: { loginAttempts: 1 } };
  
  // Lock account after 5 failed attempts for 2 hours
  if (this.loginAttempts + 1 >= 5 && !this.isLocked()) {
    updates.$set = { lockUntil: new Date(Date.now() + 2 * 60 * 60 * 1000) };
  }
  
  return this.updateOne(updates);
};

// Instance method to reset login attempts
UserSchema.methods.resetLoginAttempts = async function(): Promise<void> {
  return this.updateOne({
    $unset: { loginAttempts: 1, lockUntil: 1 }
  });
};

// Static methods
UserSchema.statics.findByEmail = function(email: string) {
  return this.findOne({ email: email.toLowerCase(), isActive: true });
};

UserSchema.statics.findByUsername = function(username: string) {
  return this.findOne({ username, isActive: true });
};

UserSchema.statics.findByResetToken = function(token: string) {
  const hashedToken = require('crypto')
    .createHash('sha256')
    .update(token)
    .digest('hex');
  
  return this.findOne({
    passwordResetToken: hashedToken,
    passwordResetExpires: { $gt: new Date() },
    isActive: true
  });
};

UserSchema.statics.findByVerificationToken = function(token: string) {
  const hashedToken = require('crypto')
    .createHash('sha256')
    .update(token)
    .digest('hex');
  
  return this.findOne({
    emailVerificationToken: hashedToken,
    emailVerificationExpires: { $gt: new Date() },
    isActive: true
  });
};

export const User = mongoose.model<IUser>('User', UserSchema);