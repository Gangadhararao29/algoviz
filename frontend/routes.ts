export type AppPage = 'home' | 'docs' | 'editor';
export type AppLanguage = 'javascript' | 'csharp' | 'java' | 'python';

export const ROUTES = {
  home: '/',
  docs: '/docs/',
  visualizerJavascript: '/visualizer/javascript/',
  visualizerJava: '/visualizer/java/',
  visualizerPython: '/visualizer/python/',
  visualizerCsharp: '/visualizer/csharp/',
} as const;

function normalizePath(pathname: string): string {
  const trimmed = pathname.replace(/\/+$/, '');
  return trimmed === '' ? '/' : trimmed;
}

export function getPathForState(page: AppPage, language: AppLanguage = 'javascript'): string {
  if (page === 'docs') return ROUTES.docs;
  if (page === 'editor') {
    if (language === 'java') return ROUTES.visualizerJava;
    if (language === 'python') return ROUTES.visualizerPython;
    return language === 'csharp' ? ROUTES.visualizerCsharp : ROUTES.visualizerJavascript;
  }
  return ROUTES.home;
}

export function getStateFromPath(pathname: string): {
  page: AppPage;
  language: AppLanguage;
} {
  const normalized = normalizePath(pathname);

  if (normalized === '/docs') {
    return { page: 'docs', language: 'javascript' };
  }

  if (normalized === '/visualizer/java') return { page: 'editor', language: 'java' };
  if (normalized === '/visualizer/python') return { page: 'editor', language: 'python' };

  if (normalized === '/visualizer/csharp') {
    return { page: 'editor', language: 'csharp' };
  }

  if (normalized === '/visualizer/javascript' || normalized === '/visualizer') {
    return { page: 'editor', language: 'javascript' };
  }

  return { page: 'home', language: 'javascript' };
}
