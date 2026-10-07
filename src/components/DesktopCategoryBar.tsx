import { useNavigate } from "react-router-dom";
import { useCategories } from "@/hooks/useData";

const DesktopCategoryBar = () => {
  const navigate = useNavigate();
  const { data: categories } = useCategories();

  if (!categories?.length) return null;

  return (
    <div className="hidden md:block sticky top-[68px] z-40 bg-card/98 backdrop-blur-xl border-b border-border/80">
      <div className="container mx-auto px-6">
        <div className="flex items-center gap-1 py-1.5 overflow-x-auto scrollbar-hide">
          {categories.map((cat) => (
            <button
              key={cat.id}
              onClick={() => navigate(`/search?q=${encodeURIComponent(cat.name)}`)}
              className="px-3.5 py-1.5 rounded-lg text-[13px] font-semibold text-muted-foreground hover:text-accent hover:bg-accent/8 transition-all whitespace-nowrap shrink-0"
            >
              {cat.icon} {cat.name}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

export default DesktopCategoryBar;
