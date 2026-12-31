import LoadingSpinner from '../LoadingSpinner/LoadingSpinner';
import './RouteLoading.css';

/**
 * Fills the page with the loading spinner while lazy code or authentication is pending.
 * @example <Suspense fallback={<RouteLoading />}><LazyRoute /></Suspense>
 */
export default function RouteLoading() {
  return (
    <div className="route-loading">
      <LoadingSpinner label="Loading page…" />
    </div>
  );
}
