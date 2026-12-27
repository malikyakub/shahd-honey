import { lazy, Suspense } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { LangProvider } from './context/LangProvider'
import { AuthProvider } from './context/AuthProvider'
import { CatalogProvider } from './context/CatalogProvider'
import { CartProvider } from './context/CartProvider'
import { Layout } from './components/Layout'
import { CustomerGuard } from './components/CustomerGuard'
import { Home } from './pages/Home'
import { Shop } from './pages/Shop'
import { ProductPage } from './pages/ProductPage'
import { Cart } from './pages/Cart'
import { Checkout } from './pages/Checkout'
import { OrderConfirmation } from './pages/OrderConfirmation'
import { StampCard } from './pages/StampCard'
import { Login } from './pages/Login'
import { NotFound } from './pages/NotFound'

// Lazy-load the entire admin back office so storefront visitors don't download it
const AdminGuard = lazy(() =>
  import('./components/admin/AdminGuard').then((m) => ({ default: m.AdminGuard })),
)
const AdminDashboard = lazy(() =>
  import('./pages/admin/AdminDashboard').then((m) => ({ default: m.AdminDashboard })),
)
const AdminOrders = lazy(() =>
  import('./pages/admin/AdminOrders').then((m) => ({ default: m.AdminOrders })),
)
const AdminOrderDetail = lazy(() =>
  import('./pages/admin/AdminOrderDetail').then((m) => ({ default: m.AdminOrderDetail })),
)
const AdminProducts = lazy(() =>
  import('./pages/admin/AdminProducts').then((m) => ({ default: m.AdminProducts })),
)
const AdminDrivers = lazy(() =>
  import('./pages/admin/AdminDrivers').then((m) => ({ default: m.AdminDrivers })),
)
const AdminRewards = lazy(() =>
  import('./pages/admin/AdminRewards').then((m) => ({ default: m.AdminRewards })),
)

function RouteFallback() {
  return (
    <div className="flex min-h-[60svh] items-center justify-center bg-cream">
      <Loader2 size={28} className="animate-spin text-amber-deep" />
    </div>
  )
}

export default function App() {
  return (
    <LangProvider>
      <AuthProvider>
        <CatalogProvider>
          <CartProvider>
            <BrowserRouter>
              <Routes>
                {/* Admin Section (lazy-loaded + protected by Supabase Auth + profiles.role === 'admin') */}
                <Route
                  path="/admin"
                  element={
                    <Suspense fallback={<RouteFallback />}>
                      <AdminGuard />
                    </Suspense>
                  }
                >
                  <Route index element={<AdminDashboard />} />
                  <Route path="orders" element={<AdminOrders />} />
                  <Route path="orders/:id" element={<AdminOrderDetail />} />
                  <Route path="products" element={<AdminProducts />} />
                  <Route path="drivers" element={<AdminDrivers />} />
                  <Route path="rewards" element={<AdminRewards />} />
                </Route>

                {/* Public Storefront */}
                <Route element={<Layout />}>
                  <Route path="/" element={<Home />} />
                  <Route path="/shop" element={<Shop />} />
                  <Route path="/product/:id" element={<ProductPage />} />
                  <Route path="/cart" element={<Cart />} />
                  <Route path="/checkout" element={<Checkout />} />
                  <Route path="/order/:id" element={<OrderConfirmation />} />
                  <Route path="/login" element={<Login />} />
                  <Route
                    path="/stamp-card"
                    element={
                      <CustomerGuard>
                        <StampCard />
                      </CustomerGuard>
                    }
                  />
                  <Route path="*" element={<NotFound />} />
                </Route>
              </Routes>
            </BrowserRouter>
          </CartProvider>
        </CatalogProvider>
      </AuthProvider>
    </LangProvider>
  )
}
