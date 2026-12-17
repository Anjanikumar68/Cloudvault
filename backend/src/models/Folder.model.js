import mongoose from 'mongoose';

const folderSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Folder name is required'],
      trim: true,
      minlength: [1, 'Folder name must be at least 1 character'],
      maxlength: [100, 'Folder name must not exceed 100 characters'],
    },
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Folder owner is required'],
    },
    parentFolderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Folder',
      default: null,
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
  },
  {
    timestamps: true,
  }
);

// Fast lookup of active and deleted folders per user and parent
folderSchema.index({ ownerId: 1, isDeleted: 1, parentFolderId: 1 });
folderSchema.index({ ownerId: 1, isDeleted: 1, deletedAt: -1 });
folderSchema.index({ ownerId: 1, deletionBatchId: 1 });
folderSchema.index({ isDeleted: 1, deletedAt: 1 });

// Prevent duplicate active folder names within the same parent for the same owner
folderSchema.index(
  { ownerId: 1, parentFolderId: 1, name: 1 },
  {
    unique: true,
    partialFilterExpression: { isDeleted: false },
  }
);

// Schema-level guard against direct self-parenting
folderSchema.pre('validate', function preventSelfParent(next) {
  if (this._id && this.parentFolderId && this._id.equals(this.parentFolderId)) {
    this.invalidate('parentFolderId', 'A folder cannot be its own parent.');
  }
  return next();
});

/**
 * Checks whether `candidateParentId` is `folderId` itself or one of its descendants
 * owned by `ownerId`. Used to prevent circular folder hierarchies on move operations.
 */
folderSchema.statics.isSelfOrDescendant = async function isSelfOrDescendant(
  folderId,
  candidateParentId,
  ownerId
) {
  if (!candidateParentId) return false;
  if (String(folderId) === String(candidateParentId)) return true;

  const visited = new Set();
  let currentId = candidateParentId;

  while (currentId) {
    const key = String(currentId);
    if (key === String(folderId)) {
      return true;
    }
    if (visited.has(key)) {
      break;
    }
    visited.add(key);

    const parent = await this.findOne({
      _id: currentId,
      ownerId,
      isDeleted: false,
    })
      .select('parentFolderId')
      .lean();

    currentId = parent?.parentFolderId ?? null;
  }

  return false;
};

folderSchema.set('toJSON', {
  transform(_doc, ret) {
    ret.id = ret._id.toString();
    ret.ownerId = ret.ownerId?.toString();
    ret.parentFolderId = ret.parentFolderId ? ret.parentFolderId.toString() : null;
    ret.deletedBy = ret.deletedBy ? ret.deletedBy.toString() : null;
    delete ret._id;
    delete ret.__v;
    delete ret.deletionBatchId;
    return ret;
  },
});

const Folder = mongoose.model('Folder', folderSchema);

export default Folder;
