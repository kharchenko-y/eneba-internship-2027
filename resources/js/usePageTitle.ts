import { useLayoutEffect } from 'react';

export function usePageTitle(title: string | null) {
  useLayoutEffect(() => {
    if (title !== null) document.title = `${title} – Night Arcade`;
  }, [title]);
}
