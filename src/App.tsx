import ReferenceFonts from "@/components/ReferenceFonts";
import MobileViewport from "@/components/MobileViewport";
import InstagramCallback from "@/pages/InstagramCallback";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "@/hooks/useAuth";
import { WishlistProvider } from "@/hooks/useWishlist";
import { CartProvider } from "@/hooks/useCart";
import CartPage from "./pages/CartPage";
import { ThemeProvider } from "@/contexts/ThemeContext";
import ScrollToTop from "@/components/ScrollToTop";
import PageViewTracker from "@/components/PageViewTracker";
import SupportChat from "@/components/SupportChat";
import ShopEditor from "./pages/ShopEditor";
import Index from "./pages/Index";
import SearchResults from "./pages/SearchResults";
import LooksPage from "./pages/LooksPage";
import PriceDropsPage from "./pages/PriceDropsPage";
import CuratorBioPage from "./pages/CuratorBioPage";
import AiSearch from "./pages/AiSearch";
import ProductDetail from "./pages/ProductDetail";
import AdminLogin from "./pages/AdminLogin";
import AdminPanel from "./pages/AdminPanel";
import SubadminPanel from "./pages/SubadminPanel";
import SubshopPage from "./pages/SubshopPage";
import SubscribePage from "./pages/SubscribePage";
import AuthPage from "./pages/AuthPage";
import ProfilePage from "./pages/ProfilePage";
import WishlistPage from "./pages/WishlistPage";
import CuratorsApply from "./pages/CuratorsApply";
import CuratorsLanding from "./pages/CuratorsLanding";
import CuratorsAmbassadors from "./pages/CuratorsAmbassadors";
import CuratorsGuides from "./pages/CuratorsGuides";
import NCLinksLanding from "./pages/NCLinksLanding";
import Pricing from "./pages/Pricing";
import BrandPage from "./pages/BrandPage";
import CDAdStudio from "./pages/CDAdStudio";
import OAuthConsent from "./pages/OAuthConsent";
import ExtPost from "./pages/ExtPost";
import DeepLinkRedirect from "./pages/DeepLinkRedirect";
import LivePage from "./pages/LivePage";
import LiveShowPage from "./pages/LiveShowPage";
import CommunityPage from "./pages/CommunityPage";
import NetworkingPage from "./pages/NetworkingPage";
import CommunityGroupPage from "./pages/CommunityGroupPage";
import Contact from "./pages/Contact";
import Privacy from "./pages/Privacy";
import Terms from "./pages/Terms";
import AffiliateDisclosure from "./pages/AffiliateDisclosure";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

const ApplicationRoutes = () => (
  <>
    <ReferenceFonts />
    <MobileViewport />
    <ScrollToTop />
    <PageViewTracker />
    <Routes>
        <Route path="/" element={<Index />} />
        <Route path="/search" element={<SearchResults />} />
        <Route path="/looks" element={<LooksPage />} />
        <Route path="/price-drops" element={<PriceDropsPage />} />
        <Route path="/c/:slug" element={<CuratorBioPage />} />
        <Route path="/ai" element={<AiSearch />} />
        <Route path="/product/:id" element={<ProductDetail />} />
        <Route path="/login" element={<AuthPage mode="login" />} />
        <Route path="/instagram/callback" element={<InstagramCallback />} />
        <Route path="/signup" element={<AuthPage mode="signup" />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/wishlist" element={<WishlistPage />} />
        <Route path="/admin/login" element={<AdminLogin />} />
        <Route path="/admin" element={<AdminPanel />} />
        <Route path="/subadmin" element={<SubadminPanel />} />
        <Route path="/shop/:slug" element={<SubshopPage />} />
        <Route path="/shop/:slug/edit" element={<ShopEditor />} />
        <Route path="/shop-editor" element={<ShopEditor />} />
        <Route path="/subscribe" element={<SubscribePage />} />
        <Route path="/curators" element={<CuratorsLanding />} />
        <Route path="/curators/apply" element={<CuratorsApply />} />
        <Route path="/curators/ambassadors" element={<CuratorsAmbassadors />} />
        <Route path="/referral" element={<CuratorsAmbassadors />} />
        <Route path="/curators/guides" element={<CuratorsGuides />} />
        <Route path="/nclinks" element={<NCLinksLanding />} />
        <Route path="/pricing" element={<Pricing />} />
        <Route path="/brand/:slug" element={<BrandPage />} />
        <Route path="/.lovable/oauth/consent" element={<OAuthConsent />} />
        <Route path="/ext/post" element={<ExtPost />} />
        <Route path="/l/:code" element={<DeepLinkRedirect />} />
        <Route path="/cd-ad-studio" element={<CDAdStudio />} />
        <Route path="/cart" element={<CartPage />} />
        <Route path="/live" element={<LivePage />} />
        <Route path="/live/:slug" element={<LiveShowPage />} />
        <Route path="/community" element={<CommunityPage />} />
        <Route path="/community/networking" element={<NetworkingPage />} />
        <Route path="/community/:slug" element={<CommunityGroupPage />} />
        <Route path="/contact" element={<Contact />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route path="/terms" element={<Terms />} />
        <Route path="/affiliate-disclosure" element={<AffiliateDisclosure />} />
        <Route path="/:slug" element={<ProductDetail />} />
        <Route path="*" element={<NotFound />} />
    </Routes>
    <SupportChat />
  </>
);

const App = () => (
  <QueryClientProvider client={queryClient}>
    <AuthProvider>
      <WishlistProvider>
        <CartProvider>
        <ThemeProvider>
        <TooltipProvider>
          <Toaster />
          <Sonner />
          <BrowserRouter>
            <ApplicationRoutes />
          </BrowserRouter>
        </TooltipProvider>
        </ThemeProvider>
        </CartProvider>
      </WishlistProvider>
    </AuthProvider>
  </QueryClientProvider>
);

export default App;
