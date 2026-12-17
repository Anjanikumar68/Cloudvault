import {
  createShareLink as createShareLinkService,
  createUserShare,
  getPublicShareFileStream,
  getPublicShareMetadata,
  listFileShares,
  listReceivedShares,
  listSentShares,
  revokeShareLink as revokeShareLinkService,
  revokeUserShare,
  searchUsersByEmail,
  updateUserSharePermission,
  verifyPublicSharePassword,
} from '../services/share.service.js';
import {
  validateCreateShareLinkInput,
  validateCreateUserShareInput,
  validateListSharesQuery,
  validateShareObjectId,
  validateUpdateSharePermissionInput,
} from '../validators/share.validator.js';

function buildSafeContentDisposition(dispositionType, filename) {
  const asciiFallback = filename
    .replace(/[\r\n"]/g, '_')
    .replace(/[^\x20-\x7E]/g, '_');
  const encoded = encodeURIComponent(filename);
  return `${dispositionType}; filename="${asciiFallback}"; filename*=UTF-8''${encoded}`;
}

export async function searchUsers(req, res, next) {
  try {
    const users = await searchUsersByEmail({
      query: req.query?.q,
      currentUserId: req.user.id,
    });

    return res.status(200).json({
      success: true,
      message: 'Users retrieved successfully',
      data: { users },
    });
  } catch (error) {
    return next(error);
  }
}

export async function shareWithUser(req, res, next) {
  try {
    const { fileId, email, permission } = validateCreateUserShareInput(req.body);
    const share = await createUserShare({
      ownerId: req.user.id,
      fileId,
      email,
      permission,
    });

    return res.status(201).json({
      success: true,
      message: 'File shared successfully',
      data: { share },
    });
  } catch (error) {
    return next(error);
  }
}

export async function updateSharePermission(req, res, next) {
  try {
    const shareId = validateShareObjectId(req.params.id, 'share ID');
    const permission = validateUpdateSharePermissionInput(req.body);
    const share = await updateUserSharePermission({
      shareId,
      ownerId: req.user.id,
      permission,
    });

    return res.status(200).json({
      success: true,
      message: 'Share permission updated successfully',
      data: { share },
    });
  } catch (error) {
    return next(error);
  }
}

export async function revokeShare(req, res, next) {
  try {
    const shareId = validateShareObjectId(req.params.id, 'share ID');
    const result = await revokeUserShare({
      shareId,
      ownerId: req.user.id,
    });

    return res.status(200).json({
      success: true,
      message: 'Share access revoked successfully',
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

export async function getFileShares(req, res, next) {
  try {
    const fileId = validateShareObjectId(req.params.fileId, 'file ID');
    const result = await listFileShares({
      fileId,
      ownerId: req.user.id,
    });

    return res.status(200).json({
      success: true,
      message: 'File shares retrieved successfully',
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

export async function getReceivedShares(req, res, next) {
  try {
    const options = validateListSharesQuery(req.query);
    const result = await listReceivedShares({
      userId: req.user.id,
      ...options,
    });

    return res.status(200).json({
      success: true,
      message: 'Shared files retrieved successfully',
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

export async function getSentShares(req, res, next) {
  try {
    const options = validateListSharesQuery(req.query);
    const result = await listSentShares({
      ownerId: req.user.id,
      ...options,
    });

    return res.status(200).json({
      success: true,
      message: 'Sent shares retrieved successfully',
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

export async function createLinkShare(req, res, next) {
  try {
    const { fileId, expiresAt, password } = validateCreateShareLinkInput(req.body);
    const result = await createShareLinkService({
      ownerId: req.user.id,
      fileId,
      expiresAt,
      password,
    });

    return res.status(201).json({
      success: true,
      message: 'Share link created successfully',
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

export async function revokeLinkShare(req, res, next) {
  try {
    const linkId = validateShareObjectId(req.params.id, 'share link ID');
    const result = await revokeShareLinkService({
      linkId,
      ownerId: req.user.id,
    });

    return res.status(200).json({
      success: true,
      message: 'Share link revoked successfully',
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

export async function getPublicLinkInfo(req, res, next) {
  try {
    const result = await getPublicShareMetadata({
      rawToken: req.params.token,
      cookies: req.cookies,
      headerPassword: req.headers['x-share-password'],
    });

    return res.status(200).json({
      success: true,
      message: result.requiresPassword && !result.isAuthorized
        ? 'Password required to view shared file'
        : 'Share link validated',
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

export async function verifyPublicLinkPassword(req, res, next) {
  try {
    const result = await verifyPublicSharePassword({
      rawToken: req.params.token,
      password: req.body?.password,
    });

    if (result.cookie) {
      res.cookie(result.cookie.name, result.cookie.value, result.cookie.options);
    }

    return res.status(200).json({
      success: true,
      message: 'Link unlocked successfully',
      data: {
        requiresPassword: result.requiresPassword,
        isAuthorized: result.isAuthorized,
        file: result.file,
      },
    });
  } catch (error) {
    return next(error);
  }
}

export async function previewPublicLinkFile(req, res, next) {
  try {
    const { file, stream } = await getPublicShareFileStream({
      rawToken: req.params.token,
      cookies: req.cookies,
      headerPassword: req.headers['x-share-password'],
      previewOnly: true,
    });

    res.setHeader('Content-Type', file.mimeType);
    res.setHeader(
      'Content-Disposition',
      buildSafeContentDisposition('inline', file.originalName)
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=300');

    stream.on('error', next);
    return stream.pipe(res);
  } catch (error) {
    return next(error);
  }
}

export async function downloadPublicLinkFile(req, res, next) {
  try {
    const { file, stream } = await getPublicShareFileStream({
      rawToken: req.params.token,
      cookies: req.cookies,
      headerPassword: req.headers['x-share-password'],
      previewOnly: false,
    });

    res.setHeader('Content-Type', file.mimeType);
    res.setHeader(
      'Content-Disposition',
      buildSafeContentDisposition('attachment', file.originalName)
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');

    stream.on('error', next);
    return stream.pipe(res);
  } catch (error) {
    return next(error);
  }
}
