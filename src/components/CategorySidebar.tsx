import { useNavigate, useSearchParams } from "react-router-dom";
import { useCategories } from "@/hooks/useData";

/**
 * Sticky desktop sidebar that lists all categories so users can filter
 * straight from the page without opening the slide-in menu.
 *
 * Hidden on mobile (mobile uses the bottom nav + drawer).
 */
const CategorySidebar = () => {
  const navigate = useNavigate();
  const { data: categories } = useCategories();
  const [params] = useSearchParams();
  const activeQuery = (params.get("category") || params.get("q"))?.toLowerCase();

  if (!categories?.length) return null;

  return (
    <aside className="left-nav hidden lg:block w-56 shrink-0">
      <div className="sticky top-24">
        <p className="left-nav-label text-primary mb-3">Browse</p>
        <h3 className="left-nav-label text-foreground mb-4 pb-3 border-b border-border">
          Categories
        </h3>
        <ul className="space-y-1 max-h-[72vh] overflow-y-auto pr-1">
          <li>
            <button
              onClick={() => navigate("/search")}
               className={`left-nav-item w-full text-left px-3 py-2 rounded-lg transition-all ${
                !activeQuery
                   ? "left-nav-item--active bg-primary/10 text-primary"
                  : "text-muted-foreground hover:text-foreground hover:bg-secondary/70"
              }`}
            >
              All products
            </button>
          </li>
          {categories.map((cat) => {
            const isActive = activeQuery === cat.name.toLowerCase();
            return (
              <li key={cat.id}>
                <button
                  onClick={() =>
                    navigate(`/search?category=${encodeURIComponent(cat.name)}`)
                  }
                  className={`left-nav-item w-full text-left px-3 py-2 rounded-lg truncate transition-all ${
                    isActive
                      ? "left-nav-item--active bg-primary/10 text-primary"
                      : "text-muted-foreground hover:text-foreground hover:bg-secondary/70"
                  }`}
                >
                  {cat.name}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </aside>
  );
};

export default CategorySidebar;
