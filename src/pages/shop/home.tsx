import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { GridSkeleton, ProductTile } from "../../components/bits";
import { useDistrict } from "../../components/shell";
import { buttonClass, Empty, IconButton, LinkButton, Load } from "../../components/ui";
import { query } from "../../lib/api";
import { recentProducts, useApi } from "../../lib/hooks";
import { useSession } from "../../lib/session";
import type { ProductCard } from "../../lib/types";

interface Banner { id: string; title: string; subtitle: string; ctaLabel: string; link: string | null; image: string | null }
interface Section { key: string; title: string; subtitle: string; products: ProductCard[] }
const MORE: Record<string, string> = { trending: "/products?sort=trending", offers: "/products?discounted=1&sort=discount", best_selling: "/products?sort=best_selling", new_arrivals: "/products?sort=newest", recently_added: "/products?sort=newest", featured: "/products" };

function Banners({ items }: { items: Banner[] }) {
  const [at, setAt] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (items.length < 2 || paused || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setInterval(() => setAt((i) => (i + 1) % items.length), 5000);
    return () => clearInterval(timer);
  }, [items.length, paused]);
  const b = items[at % items.length]!;
  // The photo stays clear: text sits on a small translucent panel of its own, and only the
  // elements the seller switched on appear at all. Nothing is drawn over an image-only banner.
  const overlay = Boolean(b.title || b.subtitle || b.ctaLabel);
  return (
    <section aria-label="Highlights" className="page pt-5" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
      <div className="relative grid min-h-64 overflow-hidden rounded-box bg-[#15171c] text-white sm:min-h-80">
        {b.image && <img key={b.id} src={b.image} alt="" fetchPriority="high" onError={(e) => { e.currentTarget.style.display = "none"; }} className="enter absolute inset-0 size-full object-cover" />}
        {b.link && <Link to={b.link} className="absolute inset-0 z-10 cursor-pointer" aria-label={b.title || "Open promotion"} />}
        {!b.title && <h1 className="sr-only">Featured promotions</h1>}
        {overlay && (
          <div className="pointer-events-none relative z-20 flex max-w-xl flex-col items-start justify-center p-6 sm:p-10">
            <div className="rounded-box bg-black/35 px-5 py-4 backdrop-blur-[2px] sm:px-6 sm:py-5">
              {b.title && <h1 className="text-2xl sm:text-4xl">{b.title}</h1>}
              {b.subtitle && <p className="mt-2 text-white/90 sm:text-lg">{b.subtitle}</p>}
              {b.ctaLabel && <span className={buttonClass("plain", "lg", "mt-4 border-transparent! bg-white! text-[#15171c]! hover:bg-white/90!")}>{b.ctaLabel}</span>}
            </div>
          </div>
        )}
        {items.length > 1 && <div className="absolute right-3 bottom-3 z-30 flex items-center gap-1 rounded-ctl bg-black/45"><IconButton label="Previous banner" icon={ChevronLeft} className="text-white hover:bg-white/15" onClick={() => setAt((at + items.length - 1) % items.length)} /><IconButton label="Next banner" icon={ChevronRight} className="text-white hover:bg-white/15" onClick={() => setAt(at + 1)} /></div>}
      </div>
    </section>
  );
}

/** A row that scrolls by touch, wheel or its two buttons. */
function Shelf({ products }: { products: ProductCard[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ start: true, end: true });
  useEffect(() => {
    const el = ref.current!;
    const measure = () => setEdge({ start: el.scrollLeft < 8, end: el.scrollLeft + el.clientWidth > el.scrollWidth - 8 });
    measure();
    el.addEventListener("scroll", measure, { passive: true });
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => { el.removeEventListener("scroll", measure); observer.disconnect(); };
  }, [products]);
  const move = (dir: number) => ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.8, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  return (
    <div className="relative">
      <div ref={ref} className="no-bar -mx-4 grid snap-x auto-cols-[44%] grid-flow-col gap-3 overflow-x-auto scroll-px-4 px-4 pb-1 sm:mx-0 sm:auto-cols-[30%] sm:scroll-px-0 sm:gap-4 sm:px-0 md:auto-cols-[23%] xl:auto-cols-[calc((100%-4rem)/5)]">{products.map((p) => <div key={p.id} className="flex snap-start"><ProductTile p={p} /></div>)}</div>
      {!edge.start && <IconButton label="Scroll back" icon={ChevronLeft} onClick={() => move(-1)} className="absolute top-[30%] -left-4 z-10 border bg-surface shadow-sm max-lg:hidden" />}
      {!edge.end && <IconButton label="Scroll forward" icon={ChevronRight} onClick={() => move(1)} className="absolute top-[30%] -right-4 z-10 border bg-surface shadow-sm max-lg:hidden" />}
    </div>
  );
}

export function Home() {
  const [district] = useDistrict();
  const { session } = useSession();
  const [recent] = useState(recentProducts);
  const home = useApi<{ banners: Banner[]; sections: Section[] }>(`/home${query({ district, recent: recent.join(",") })}`);
  useEffect(() => { document.title = document.title.includes("|") ? `${session?.site.siteName ?? "IoT Store"}: electronics and IoT parts in Bangladesh` : document.title; }, [session]);
  return (
    <Load of={home} skeleton={<div className="page pt-8"><GridSkeleton n={10} /></div>}>
      {(data) => {
        const sections = data.sections.filter((s) => s.products.length);
        const hasProducts = sections.length > 0;
        return (
          <>
            {data.banners.length ? <Banners items={data.banners} /> : <div className="page pt-6 pb-1"><div className="relative overflow-hidden rounded-box bg-[#15171c] p-6 text-[#f4f1ea] sm:p-10"><div aria-hidden className="pointer-events-none absolute inset-0 opacity-[0.13] [background-image:linear-gradient(#f4f1ea_1px,transparent_1px),linear-gradient(90deg,#f4f1ea_1px,transparent_1px)] [background-size:24px_24px]" /><p className="relative font-mono text-xs tracking-[0.2em] text-[#ff8a4f] uppercase">Electronics · IoT · Robotics</p><h1 className="relative mt-3 max-w-2xl text-3xl sm:text-5xl">Boards, sensors and parts for makers and engineers</h1><p className="relative mt-4 max-w-xl text-[#f4f1ea]/75">One store, one stock list. Pay cash on delivery or by mobile wallet, and track every order from your account.</p><div className="relative mt-7 flex flex-wrap gap-3"><LinkButton to="/products" tone="primary" size="lg">Browse parts</LinkButton><LinkButton to="/categories" tone="plain" size="lg" className="border-[#f4f1ea]/35 bg-transparent text-[#f4f1ea] hover:bg-[#f4f1ea]/10">Categories</LinkButton></div></div></div>}
            <div className="page space-y-11 pt-6">
              {sections.map((s) => (
                <section key={s.key} aria-labelledby={`s-${s.key}`}>
                  <div className="mb-4 flex items-end justify-between gap-4">
                    <div><h2 id={`s-${s.key}`} className="text-xl">{s.title}</h2>{s.subtitle && <p className="text-muted">{s.subtitle}</p>}</div>
                    {MORE[s.key] && <Link to={MORE[s.key]!} className="inline-flex shrink-0 items-center gap-1 font-medium text-brand hover:underline">See all<ArrowRight className="size-4" aria-hidden /></Link>}
                  </div>
                  <Shelf products={s.products!} />
                </section>
              ))}
              {!hasProducts && <Empty title="No products yet" action={<LinkButton to="/products" tone="primary">Browse the catalogue</LinkButton>}>New products are being added. Check back soon.</Empty>}
            </div>
          </>
        );
      }}
    </Load>
  );
}
