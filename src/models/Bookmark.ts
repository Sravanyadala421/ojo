import mongoose, { Schema, Document } from 'mongoose';

// Bookmark category interface
interface IBookmarkCategory {
  name: string;
  color?: string;
  description?: string;
}

// Bookmark notes interface
interface IBookmarkNote {
  content: string;
  createdAt: Date;
  updatedAt: Date;
}

// Main Bookmark interface
export interface IBookmark extends Document {
  // User reference
  userId: mongoose.Types.ObjectId;
  
  // Person reference
  personId: string;
  personName: string;
  personSlug: string;
  
  // Bookmark organization
  category: IBookmarkCategory;
  tags: string[];
  
  // Bookmark metadata
  title?: string; // Custom title for the bookmark
  notes: IBookmarkNote[];
  
  // Bookmark behavior
  isPrivate: boolean;
  isFavorite: boolean;
  reminderDate?: Date;
  reminderSent: boolean;
  
  // Access tracking
  accessCount: number;
  lastAccessed?: Date;
  
  // Source tracking
  bookmarkedFrom: 'search' | 'profile' | 'timeline' | 'recommendation' | 'share';
  sourceSearchQuery?: string;
  sourceUrl?: string;
  
  // Sharing
  isShared: boolean;
  shareToken?: string;
  shareExpires?: Date;
  sharedWith: Array<{
    userId?: mongoose.Types.ObjectId;
    email?: string;
    sharedAt: Date;
    permissions: 'view' | 'edit';
  }>;
  
  // Metadata
  createdAt: Date;
  updatedAt: Date;
  isDeleted: boolean;
}

// Bookmark category sub-schema
const BookmarkCategorySchema = new Schema<IBookmarkCategory>({
  name: { 
    type: String, 
    required: true, 
    trim: true,
    maxlength: 50
  },
  color: { 
    type: String, 
    trim: true,
    match: [/^#[0-9A-F]{6}$/i, 'Color must be a valid hex color']
  },
  description: { 
    type: String, 
    trim: true,
    maxlength: 200
  }
}, { _id: false });

// Bookmark notes sub-schema
const BookmarkNoteSchema = new Schema<IBookmarkNote>({
  content: { 
    type: String, 
    required: true, 
    trim: true,
    maxlength: 1000
  },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
}, { _id: false });

// Main Bookmark schema
const BookmarkSchema = new Schema<IBookmark>({
  // User reference
  userId: { 
    type: Schema.Types.ObjectId, 
    ref: 'User', 
    required: true,
    index: true
  },
  
  // Person reference
  personId: { 
    type: String, 
    required: true, 
    trim: true,
    index: true
  },
  personName: { 
    type: String, 
    required: true, 
    trim: true
  },
  personSlug: { 
    type: String, 
    required: true, 
    trim: true,
    lowercase: true
  },
  
  // Bookmark organization
  category: { 
    type: BookmarkCategorySchema, 
    default: () => ({ name: 'General' })
  },
  tags: [{ 
    type: String, 
    trim: true, 
    lowercase: true,
    maxlength: 30
  }],
  
  // Bookmark metadata
  title: { 
    type: String, 
    trim: true,
    maxlength: 100
  },
  notes: [BookmarkNoteSchema],
  
  // Bookmark behavior
  isPrivate: { type: Boolean, default: true },
  isFavorite: { type: Boolean, default: false },
  reminderDate: { type: Date },
  reminderSent: { type: Boolean, default: false },
  
  // Access tracking
  accessCount: { type: Number, default: 0, min: 0 },
  lastAccessed: { type: Date },
  
  // Source tracking
  bookmarkedFrom: { 
    type: String, 
    required: true,
    enum: ['search', 'profile', 'timeline', 'recommendation', 'share']
  },
  sourceSearchQuery: { type: String, trim: true },
  sourceUrl: { type: String, trim: true },
  
  // Sharing
  isShared: { type: Boolean, default: false },
  shareToken: { type: String, trim: true, unique: true, sparse: true },
  shareExpires: { type: Date },
  sharedWith: [{
    userId: { type: Schema.Types.ObjectId, ref: 'User' },
    email: { type: String, trim: true, lowercase: true },
    sharedAt: { type: Date, default: Date.now },
    permissions: { 
      type: String, 
      enum: ['view', 'edit'], 
      default: 'view' 
    }
  }],
  
  // Metadata
  isDeleted: { type: Boolean, default: false }
}, {
  timestamps: true,
  collection: 'bookmarks'
});

// Indexes for performance and queries
BookmarkSchema.index({ userId: 1, createdAt: -1 });
BookmarkSchema.index({ userId: 1, personId: 1 }, { unique: true });
BookmarkSchema.index({ userId: 1, 'category.name': 1 });
BookmarkSchema.index({ userId: 1, tags: 1 });
BookmarkSchema.index({ userId: 1, isFavorite: 1 });
BookmarkSchema.index({ userId: 1, isDeleted: 1 });
BookmarkSchema.index({ personId: 1 });
BookmarkSchema.index({ shareToken: 1 });
BookmarkSchema.index({ reminderDate: 1, reminderSent: 1 });

// Compound indexes for common queries
BookmarkSchema.index({ userId: 1, isDeleted: 1, createdAt: -1 });
BookmarkSchema.index({ userId: 1, isFavorite: 1, isDeleted: 1 });
BookmarkSchema.index({ userId: 1, 'category.name': 1, isDeleted: 1 });

// Pre-save middleware
BookmarkSchema.pre('save', function(next) {
  // Set default title if not provided
  if (!this.title) {
    this.title = this.personName;
  }
  
  // Update notes timestamp
  if (this.isModified('notes')) {
    this.notes.forEach(note => {
      if (note.isNew) {
        note.createdAt = new Date();
      }
      note.updatedAt = new Date();
    });
  }
  
  // Clean up tags (remove duplicates, empty strings)
  if (this.isModified('tags')) {
    this.tags = [...new Set(this.tags.filter(tag => tag.trim().length > 0))];
  }
  
  next();
});

// Instance methods
BookmarkSchema.methods.incrementAccess = function(): Promise<IBookmark> {
  this.accessCount += 1;
  this.lastAccessed = new Date();
  return this.save();
};

BookmarkSchema.methods.addNote = function(content: string): Promise<IBookmark> {
  this.notes.push({
    content: content.trim(),
    createdAt: new Date(),
    updatedAt: new Date()
  });
  return this.save();
};

BookmarkSchema.methods.updateNote = function(noteIndex: number, content: string): Promise<IBookmark> {
  if (this.notes[noteIndex]) {
    this.notes[noteIndex].content = content.trim();
    this.notes[noteIndex].updatedAt = new Date();
  }
  return this.save();
};

BookmarkSchema.methods.removeNote = function(noteIndex: number): Promise<IBookmark> {
  if (this.notes[noteIndex]) {
    this.notes.splice(noteIndex, 1);
  }
  return this.save();
};

BookmarkSchema.methods.toggleFavorite = function(): Promise<IBookmark> {
  this.isFavorite = !this.isFavorite;
  return this.save();
};

BookmarkSchema.methods.setReminder = function(date: Date): Promise<IBookmark> {
  this.reminderDate = date;
  this.reminderSent = false;
  return this.save();
};

BookmarkSchema.methods.generateShareToken = function(expiresInDays: number = 30): string {
  const token = require('crypto').randomBytes(32).toString('hex');
  this.shareToken = token;
  this.shareExpires = new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000);
  this.isShared = true;
  return token;
};

BookmarkSchema.methods.shareWith = function(userIdOrEmail: string, permissions: 'view' | 'edit' = 'view'): Promise<IBookmark> {
  const isEmail = userIdOrEmail.includes('@');
  const shareEntry = {
    [isEmail ? 'email' : 'userId']: userIdOrEmail,
    sharedAt: new Date(),
    permissions
  };
  
  // Remove existing share with same user/email
  this.sharedWith = this.sharedWith.filter(share => {
    if (isEmail) {
      return share.email !== userIdOrEmail;
    } else {
      return share.userId?.toString() !== userIdOrEmail;
    }
  });
  
  this.sharedWith.push(shareEntry);
  this.isShared = true;
  return this.save();
};

BookmarkSchema.methods.revokeShare = function(userIdOrEmail: string): Promise<IBookmark> {
  const isEmail = userIdOrEmail.includes('@');
  this.sharedWith = this.sharedWith.filter(share => {
    if (isEmail) {
      return share.email !== userIdOrEmail;
    } else {
      return share.userId?.toString() !== userIdOrEmail;
    }
  });
  
  if (this.sharedWith.length === 0) {
    this.isShared = false;
    this.shareToken = undefined;
    this.shareExpires = undefined;
  }
  
  return this.save();
};

BookmarkSchema.methods.softDelete = function(): Promise<IBookmark> {
  this.isDeleted = true;
  return this.save();
};

// Static methods
BookmarkSchema.statics.findByUser = function(userId: mongoose.Types.ObjectId, options: {
  category?: string;
  tags?: string[];
  isFavorite?: boolean;
  limit?: number;
  skip?: number;
} = {}) {
  const query: any = { userId, isDeleted: false };
  
  if (options.category) {
    query['category.name'] = options.category;
  }
  
  if (options.tags && options.tags.length > 0) {
    query.tags = { $in: options.tags };
  }
  
  if (options.isFavorite !== undefined) {
    query.isFavorite = options.isFavorite;
  }
  
  return this.find(query)
    .sort({ isFavorite: -1, createdAt: -1 })
    .limit(options.limit || 50)
    .skip(options.skip || 0);
};

BookmarkSchema.statics.findByPerson = function(personId: string, userId?: mongoose.Types.ObjectId) {
  const query: any = { personId, isDeleted: false };
  
  if (userId) {
    query.userId = userId;
  } else {
    query.isPrivate = false;
  }
  
  return this.find(query).sort({ createdAt: -1 });
};

BookmarkSchema.statics.findByShareToken = function(shareToken: string) {
  return this.findOne({
    shareToken,
    shareExpires: { $gt: new Date() },
    isShared: true,
    isDeleted: false
  });
};

BookmarkSchema.statics.getUserCategories = function(userId: mongoose.Types.ObjectId) {
  return this.aggregate([
    {
      $match: { userId, isDeleted: false }
    },
    {
      $group: {
        _id: '$category.name',
        count: { $sum: 1 },
        color: { $first: '$category.color' },
        description: { $first: '$category.description' }
      }
    },
    {
      $sort: { count: -1 }
    }
  ]);
};

BookmarkSchema.statics.getUserTags = function(userId: mongoose.Types.ObjectId) {
  return this.aggregate([
    {
      $match: { userId, isDeleted: false }
    },
    {
      $unwind: '$tags'
    },
    {
      $group: {
        _id: '$tags',
        count: { $sum: 1 }
      }
    },
    {
      $sort: { count: -1 }
    },
    {
      $limit: 50
    }
  ]);
};

BookmarkSchema.statics.getDueReminders = function() {
  return this.find({
    reminderDate: { $lte: new Date() },
    reminderSent: false,
    isDeleted: false
  });
};

BookmarkSchema.statics.getUserBookmarkStats = function(userId: mongoose.Types.ObjectId) {
  return this.aggregate([
    {
      $match: { userId, isDeleted: false }
    },
    {
      $group: {
        _id: null,
        totalBookmarks: { $sum: 1 },
        favoriteCount: { $sum: { $cond: ['$isFavorite', 1, 0] } },
        privateCount: { $sum: { $cond: ['$isPrivate', 1, 0] } },
        sharedCount: { $sum: { $cond: ['$isShared', 1, 0] } },
        totalAccesses: { $sum: '$accessCount' },
        avgAccessesPerBookmark: { $avg: '$accessCount' },
        categoriesUsed: { $addToSet: '$category.name' },
        tagsUsed: { $addToSet: '$tags' }
      }
    },
    {
      $project: {
        _id: 0,
        totalBookmarks: 1,
        favoriteCount: 1,
        privateCount: 1,
        sharedCount: 1,
        totalAccesses: 1,
        avgAccessesPerBookmark: { $round: ['$avgAccessesPerBookmark', 2] },
        uniqueCategories: { $size: '$categoriesUsed' },
        uniqueTags: { $size: { $reduce: { input: '$tagsUsed', initialValue: [], in: { $setUnion: ['$$value', '$$this'] } } } }
      }
    }
  ]);
};

BookmarkSchema.statics.cleanupExpiredShares = function() {
  return this.updateMany(
    {
      shareExpires: { $lt: new Date() },
      isShared: true
    },
    {
      $set: { isShared: false },
      $unset: { shareToken: 1, shareExpires: 1 }
    }
  );
};

export const Bookmark = mongoose.model<IBookmark>('Bookmark', BookmarkSchema);