import { lazy, Suspense } from "react";
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  Outlet,
} from "react-router-dom";
import { useSession, SessionProvider } from "./hooks/useSession";
import { ToastProvider, Loading, ErrorState } from "./components/UI";
import { AdminLayout } from "./layouts/AdminLayout";
import { Login } from "./pages/Login";
const Dashboard = lazy(() =>
  import("./pages/Dashboard").then((m) => ({ default: m.Dashboard })),
);
const Products = lazy(() =>
  import("./pages/Products").then((m) => ({ default: m.Products })),
);
const Bundles = lazy(() =>
  import("./pages/Bundles").then((m) => ({ default: m.Bundles })),
);
const BundleEditor = lazy(() =>
  import("./pages/BundleEditor").then((m) => ({ default: m.BundleEditor })),
);
const ProductEditor = lazy(() =>
  import("./pages/ProductEditor").then((m) => ({ default: m.ProductEditor })),
);
const Taxonomies = lazy(() =>
  import("./pages/Taxonomies").then((m) => ({ default: m.Taxonomies })),
);
const Media = lazy(() =>
  import("./pages/Media").then((m) => ({ default: m.Media })),
);
const Users = lazy(() =>
  import("./pages/Users").then((m) => ({ default: m.Users })),
);
const Settings = lazy(() =>
  import("./pages/Settings").then((m) => ({ default: m.Settings })),
);
function Protected() {
  const { user, loading, error, retrySession } = useSession();
  if (loading) return <Loading />;
  if (error && !user) return <ErrorState text={error} retry={retrySession} />;
  return user ? (
    <>
      {error && (
        <div className="error-banner" role="alert">
          {error}{" "}
          <button
            type="button"
            className="btn secondary"
            onClick={retrySession}
          >
            Retry session verification
          </button>
        </div>
      )}
      <Outlet />
    </>
  ) : (
    <Navigate to="/login" replace />
  );
}
export function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <SessionProvider>
          <Suspense fallback={<Loading />}>
            <Routes>
              <Route path="/login" element={<Login />} />
              <Route element={<Protected />}>
                <Route element={<AdminLayout />}>
                  <Route index element={<Dashboard />} />
                  <Route path="products" element={<Products />} />
                  <Route path="bundles" element={<Bundles />} />
                  <Route
                    path="bundles/new"
                    element={<BundleEditor key="new-bundle" creating />}
                  />
                  <Route
                    path="bundles/:id"
                    element={
                      <BundleEditor key="edit-bundle" creating={false} />
                    }
                  />
                  <Route
                    path="products/new"
                    element={<ProductEditor key="create" mode="create" />}
                  />
                  <Route
                    path="products/:id"
                    element={<ProductEditor key="edit" mode="edit" />}
                  />
                  <Route
                    path="categories"
                    element={<Taxonomies key="categories" kind="categories" />}
                  />
                  <Route
                    path="collections"
                    element={
                      <Taxonomies key="collections" kind="collections" />
                    }
                  />
                  <Route path="users" element={<Users />} />
                  <Route path="media" element={<Media />} />
                  <Route path="settings" element={<Settings />} />
                </Route>
              </Route>
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </SessionProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
