import { motion } from "framer-motion";
import { ArrowRight, Gift, Timer, Sparkles } from "lucide-react";
import { useNavigate } from "react-router-dom";

interface PromoBannerProps {
  variant?: "blue" | "warm" | "green";
}

const bannerData = {
  blue: {
    icon: Sparkles,
    title: "Flash Sale — Electronics",
    subtitle: "Up to 60% off on gadgets & wearables",
    cta: "Shop Now",
    query: "electronics",
    bg: "gradient-hero",
  },
  warm: {
    icon: Gift,
    title: "Fashion & Lifestyle",
    subtitle: "Premium brands at unbeatable prices",
    cta: "Explore",
    query: "fashion",
    bg: "gradient-warm",
  },
  green: {
    icon: Timer,
    title: "Daily Deals",
    subtitle: "Grab today's best deals before midnight",
    cta: "View Deals",
    query: "best deals",
    bg: "gradient-green",
  },
};

const PromoBanner = ({ variant = "blue" }: PromoBannerProps) => {
  const navigate = useNavigate();
  const data = bannerData[variant];
  const Icon = data.icon;

  return (
    <section className="py-2 md:py-3">
      <div className="container mx-auto px-4 md:px-6">
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.3 }}
          onClick={() => navigate(`/search?q=${encodeURIComponent(data.query)}`)}
          className={`relative rounded-2xl overflow-hidden ${data.bg} p-4 md:p-6 cursor-pointer group hover:shadow-elevated transition-all duration-200`}
        >
          <div className="absolute top-0 right-0 w-40 h-40 bg-white/10 rounded-full blur-2xl" />
          <div className="relative z-10 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="p-2.5 rounded-xl bg-white/20 shrink-0">
                <Icon className="h-5 w-5 text-white" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm md:text-base font-bold font-display text-white truncate">{data.title}</h3>
                <p className="text-[11px] md:text-xs text-white/75 truncate">{data.subtitle}</p>
              </div>
            </div>
            <button className="shrink-0 bg-white/20 hover:bg-white/30 text-white text-[11px] md:text-xs font-bold px-4 md:px-5 py-2 rounded-xl transition-colors flex items-center gap-1.5 whitespace-nowrap backdrop-blur-sm">
              {data.cta} <ArrowRight className="h-3 w-3 group-hover:translate-x-0.5 transition-transform" />
            </button>
          </div>
        </motion.div>
      </div>
    </section>
  );
};

export default PromoBanner;
