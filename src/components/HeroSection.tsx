import { ArrowDownRight, MapPin, Phone } from 'lucide-react';
import { DishImage } from './DishImage';

export function HeroSection() {
  return (
    <section id="top" className="border-b border-[#E5E3DC] bg-[#FAFAF8]">
      <div className="mx-auto grid max-w-6xl grid-cols-1 items-stretch gap-10 px-4 py-10 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:py-16">
        <div className="flex flex-col justify-between lg:col-span-6 min-w-0">
          <div className="min-w-0">
            <p className="text-xs font-medium tracking-wide text-[#52514B]">
              Cafe & Restaurant · Fifth Settlement, New Cairo
            </p>

            <h1 className="font-display mt-4 text-3xl font-semibold leading-[1.08] tracking-tight text-[#161614] sm:text-4xl lg:text-5xl xl:text-[3.25rem] [text-wrap:balance]">
              The Way Cafe & Restaurant
            </h1>

            <p className="mt-4 max-w-xl text-sm leading-relaxed text-[#46453F] sm:text-base">
              From signature burgers and grilled specials to fresh salads, pasta, and freshly squeezed
              juices — order online in 30 seconds for Fifth Settlement delivery,
              takeaway, or dine-in without waiting on the phone.
            </p>

            <div className="mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#52514B] sm:text-sm tabular-nums">
              <span className="font-semibold text-[#161614]">4.2 ★</span>
              <span aria-hidden="true">·</span>
              <span>1,048 Google reviews</span>
              <span aria-hidden="true">·</span>
              <span>E£200–400 per person</span>
              <span aria-hidden="true">·</span>
              <span>Open · Closes 2 AM</span>
            </div>

            <div className="mt-6 flex flex-col sm:flex-row sm:flex-wrap items-start sm:items-center gap-3">
              <a
                href="#menu"
                className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-lg bg-[#1F4E3D] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#173B2E] whitespace-nowrap shrink-0"
              >
                <span>Order Online Now</span>
                <ArrowDownRight className="h-4 w-4" aria-hidden="true" />
              </a>

              <a
                href="tel:01067450022"
                className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-lg border border-[#D4D1C7] bg-white px-5 py-2.5 text-sm font-medium text-[#161614] transition-colors hover:bg-[#F2F1ED] whitespace-nowrap shrink-0"
              >
                <Phone className="h-4 w-4 text-[#1F4E3D]" aria-hidden="true" />
                <span className="tabular-nums">010 67450022</span>
              </a>

              <a
                href="https://www.google.com/maps/search/?api=1&query=The+Way+Cafe+%26+Restaurant+Fifth+Settlement+New+Cairo"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex w-full sm:w-auto items-center justify-center gap-1.5 text-sm font-medium text-[#1F4E3D] underline-offset-4 hover:underline whitespace-nowrap shrink-0"
              >
                <MapPin className="h-4 w-4" aria-hidden="true" />
                <span>Directions</span>
              </a>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-3 gap-4 border-t border-[#E5E3DC] pt-6 sm:mt-8">
            <div className="min-w-0">
              <p className="text-[10px] font-medium text-[#6B6A63] uppercase tracking-wide">Service Options</p>
              <p className="mt-1 text-sm font-semibold text-[#161614] truncate">
                Delivery, Takeaway &amp; Dine-in
              </p>
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-medium text-[#6B6A63] uppercase tracking-wide">Evening Hours</p>
              <p className="mt-1 text-sm font-semibold text-[#161614] tabular-nums truncate">
                Open until 2:00 AM
              </p>
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-medium text-[#6B6A63] uppercase tracking-wide">Location</p>
              <p className="mt-1 text-sm font-semibold text-[#161614] truncate">
                Fifth Settlement, New Cairo
              </p>
            </div>
          </div>
        </div>

        <div className="lg:col-span-6 min-w-0">
          <div className="relative h-60 overflow-hidden rounded-xl bg-[#EFECE6] sm:h-72 lg:h-full lg:min-h-[400px]">
            <DishImage
              src="/src/assets/images/hero_coco_dining_1795014901432.jpg"
              alt="The Way Cafe & Restaurant dining table spread with signature burger, grilled chicken, and iced coffee"
              className="h-full w-full object-cover"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
