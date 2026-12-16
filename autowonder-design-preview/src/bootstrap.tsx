import { StrictMode, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { createAppRoutes } from '@/app/router';
import { FontSketchPage } from './FontSketchPage';
import { BrandBootstrap } from '@/app/BrandBootstrap';
import { ContentErrorBoundary } from '@/shared/components/ContentErrorBoundary';
import { LocaleProvider, useLocale } from '@/shared/i18n/LocaleProvider';
import { AppearanceProvider } from '@/shared/theme/AppearanceProvider';
import { BRANDING_QUERY_KEY, DEFAULT_BRANDING, getPublicBranding } from '@/features/platform/brandingApi';
import { refreshTenantScopedQueries } from '@/features/workitem/queryCache';

const basename = import.meta.env.BASE_URL.replace(/\/+$/, '') || '/';

/** The original router is created without a basename, so the preview mounts the same route tree under its own base. */
const router = createBrowserRouter(
  [{ path: '/design/font-sketch', element: <FontSketchPage /> }, ...createAppRoutes()],
  { basename },
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30_000,
      refetchOnWindowFocus: false,
    },
  },
});

function BrandedApp() {
  const { data: branding, isError, isFetching, refetch } = useQuery({
    queryKey: BRANDING_QUERY_KEY,
    queryFn: getPublicBranding,
  });
  const platformName = branding ? branding.platformName || DEFAULT_BRANDING.platformName : null;

  useEffect(() => {
    if (!platformName) return;
    document.title = platformName;
  }, [platformName]);

  if (!branding) {
    return <BrandBootstrap failed={isError} retrying={isFetching} onRetry={() => { void refetch(); }} />;
  }

  return (
    <AppearanceProvider accent={branding.primaryColor || DEFAULT_BRANDING.primaryColor}>
      <RouterProvider router={router} />
    </AppearanceProvider>
  );
}

function PreviewApp() {
  useLocale();
  useEffect(() => {
    const resetContext = () => { void refreshTenantScopedQueries(queryClient); };
    window.addEventListener('aw:workspace-context-synchronized', resetContext);
    return () => window.removeEventListener('aw:workspace-context-synchronized', resetContext);
  }, []);
  return (
    <QueryClientProvider client={queryClient}>
      <BrandedApp />
    </QueryClientProvider>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LocaleProvider>
      <ContentErrorBoundary>
        <PreviewApp />
      </ContentErrorBoundary>
    </LocaleProvider>
  </StrictMode>,
);
