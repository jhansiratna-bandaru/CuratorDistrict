import BrandHeader from "@/components/BrandHeader";
import SideMenu from "@/components/SideMenu";
import Footer from "@/components/Footer";
import MobileBottomNav from "@/components/MobileBottomNav";
import SocialFloatButtons from "@/components/SocialFloatButtons";
import EmailSubscribe from "@/components/EmailSubscribe";

const SubscribePage = () => {
  return (
    <div className="min-h-screen flex flex-col pb-16 md:pb-0">
      <><SideMenu /><BrandHeader /></>
      <main className="flex-1 flex items-center justify-center py-8">
        <EmailSubscribe />
      </main>
      <Footer />
      <MobileBottomNav />
      <SocialFloatButtons />
    </div>
  );
};

export default SubscribePage;
