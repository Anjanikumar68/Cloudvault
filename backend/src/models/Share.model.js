import mongoose from 'mongoose';

const shareSchema = new mongoose.Schema(
  {
    fileId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'File',
      required: [true, 'File reference is required'],
    },
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Owner reference is required'],
    },
    sharedWithUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    permission: {
      type: String,
      enum: ['viewer', 'editor'],
      default: 'viewer',
      required: true,
    },
    shareType: {
      type: String,
      enum: ['user', 'link'],
      required: [true, 'Share type is required'],
    },
    tokenHash: {
      type: String,
      trim: true,
      select: false,
    },
    expiresAt: {
      type: Date,
      default: null,
    },
    passwordHash: {
      type: String,
      default: null,
      select: false,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    revokedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// Prevent duplicate active shares between the same owner/file and recipient
shareSchema.index(
  { fileId: 1, sharedWithUserId: 1, shareType: 1 },
  {
    unique: true,
    partialFilterExpression: {
      shareType: 'user',
      isActive: true,
    },
  }
);

// Fast unique lookup for link tokens by SHA-256 hash
shareSchema.index(
  { tokenHash: 1 },
  {
    unique: true,
    partialFilterExpression: {
      shareType: 'link',
      tokenHash: { $type: 'string' },
    },
  }
);

shareSchema.index({ sharedWithUserId: 1, shareType: 1, isActive: 1, createdAt: -1 });
shareSchema.index({ ownerId: 1, isActive: 1, createdAt: -1 });
shareSchema.index({ fileId: 1, isActive: 1 });

shareSchema.set('toJSON', {
  transform(_doc, ret) {
    ret.id = ret._id.toString();
    ret.fileId = ret.fileId?.toString();
    ret.ownerId = ret.ownerId?.toString();
    ret.sharedWithUserId = ret.sharedWithUserId ? ret.sharedWithUserId.toString() : null;
    delete ret._id;
    delete ret.__v;
    delete ret.tokenHash;
    delete ret.passwordHash;
    return ret;
  },
});

const Share = mongoose.model('Share', shareSchema);

export default Share;
