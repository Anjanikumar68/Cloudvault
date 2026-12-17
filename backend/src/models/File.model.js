import mongoose from 'mongoose';

const fileSchema = new mongoose.Schema(
  {
    originalName: {
      type: String,
      required: [true, 'File name is required'],
      trim: true,
      minlength: [1, 'File name is required'],
      maxlength: [255, 'File name must not exceed 255 characters'],
    },
    storageKey: {
      type: String,
      required: [true, 'Storage key is required'],
      trim: true,
      select: false,
    },
    mimeType: {
      type: String,
      required: [true, 'MIME type is required'],
      trim: true,
      lowercase: true,
      maxlength: [127, 'MIME type is invalid'],
    },
    extension: {
      type: String,
      required: [true, 'File extension is required'],
      trim: true,
      lowercase: true,
      maxlength: [16, 'Extension is invalid'],
    },
    size: {
      type: Number,
      required: [true, 'File size is required'],
      min: [0, 'File size cannot be negative'],
    },
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'File owner is required'],
    },
    folderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Folder',
      default: null,
    },
    storageProvider: {
      type: String,
      enum: ['local', 's3'],
      default: 'local',
    },
    isDeleted: {
      type: Boolean,
      default: false,
    },
    deletedAt: {
      type: Date,
      default: null,
    },
    deletedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    deletionBatchId: {
      type: String,
      trim: true,
      default: null,
      select: false,
    },
    storageCleanupPending: {
      type: Boolean,
      default: false,
      select: false,
    },
  },
  {
    timestamps: true,
  }
);

fileSchema.index({ storageKey: 1 }, { unique: true });
fileSchema.index({ ownerId: 1, isDeleted: 1, folderId: 1, createdAt: -1 });
fileSchema.index({ ownerId: 1, isDeleted: 1, createdAt: -1 });
fileSchema.index({ ownerId: 1, isDeleted: 1, deletedAt: -1 });
fileSchema.index({ isDeleted: 1, deletedAt: 1 });

fileSchema.set('toJSON', {
  transform(_doc, ret) {
    ret.id = ret._id.toString();
    ret.ownerId = ret.ownerId?.toString();
    ret.folderId = ret.folderId ? ret.folderId.toString() : null;
    ret.deletedBy = ret.deletedBy ? ret.deletedBy.toString() : null;
    delete ret._id;
    delete ret.__v;
    delete ret.storageKey;
    delete ret.deletionBatchId;
    delete ret.storageCleanupPending;
    return ret;
  },
});

const File = mongoose.model('File', fileSchema);

export default File;
