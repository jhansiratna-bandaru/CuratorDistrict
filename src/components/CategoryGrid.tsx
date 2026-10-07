import { useNavigate } from "react-router-dom";
import { useCategories } from "@/hooks/useData";
import { Skeleton } from "@/components/ui/skeleton";

const CategoryGrid = () => {
  const navigate = useNavigate();
  const { data: categories, isLoading } = useCategories();

  if (isLoading) {
    return (
      <section className="py-16 md:py-20">
        <div className="container mx-auto px-6 md:px-10">
          <Skeleton className="h-8 w-48 mb-6" />
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[...Array(8)].map((_, i) => (
              <Skeleton key={i} className="aspect-[4/5]" />
            ))}
          </div>
        </div>
      </section>
    );
  }

  if (!categories?.length) return null;

  return (
    <section className="py-16 md:py-24">
      <div className="container mx-auto px-6 md:px-10">
        <div className="mb-10 md:mb-12">
          <p className="editorial-eyebrow mb-3">Shop by</p>
          <h2 className="font-serif text-4xl md:text-5xl text-foreground leading-none">
            <em className="italic">category</em>
          </h2>
          <p className="mt-3 text-sm text-muted-foreground max-w-md">
            Confidently shop the best of every category.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 md:gap-6">
          {categories.map((cat) => (
            <button
              key={cat.id}
              onClick={() => navigate(`/search?q=${encodeURIComponent(cat.name)}`)}
              className="group relative aspect-[4/5] overflow-hidden bg-secondary"
            >
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-gradient-to-br from-secondary to-muted/70 group-hover:from-foreground group-hover:to-foreground transition-all duration-500">
                <span className="text-5xl md:text-6xl group-hover:scale-110 group-hover:opacity-90 transition-transform duration-500">
                  {cat.icon || "📦"}
                </span>
                <span className="font-serif italic text-lg md:text-xl text-foreground group-hover:text-background transition-colors">
                  {cat.name}
                </span>
              </div>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
};

export default CategoryGrid;
