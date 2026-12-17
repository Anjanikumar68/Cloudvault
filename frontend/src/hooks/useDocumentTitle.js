import { useEffect } from 'react';

/**
 * Sets the document title when the page mounts or title changes.
 */
export function useDocumentTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} · CloudVault` : 'CloudVault — Cloud File Management';
  }, [title]);
}
