import { ArrowDownRight, MapPin, Phone } from 'lucide-react';
import { DishImage } from './DishImage';

export function HeroSection() {
  return (
    <section id="top" className="border-b border-[#E5E3DC] bg-[#FAFAF8]">
      <div className="mx-auto grid max-w-6xl grid-cols-1 items-stretch gap-10 px-4 py-10 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:py-16">
        <div className="flex flex-col justify-between lg:col-span-6">
          <div>
            <p className="text-xs font-medium tracking-wide text-[#52514B]">
              Eclectic Restaurant · Located in Gold&apos;s Gym, Madinaty
            </p>

            <h1 className="font-display mt-4 text-4xl font-semibold leading-[1.08] tracking-tight text-[#161614] sm:text-5xl lg:text-[3.25rem] [text-wrap:balance]">
              Coco Restaurants Madinaty
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-[#46453F]">
              From double-patty Coco Burgers and Pineapple Teriyaki Chicken to
              truffle-glazed tenderloins, seafood risotto, and freshly squeezed
              juices — order online in 30 seconds for Madinaty delivery,
              takeaway, or dine-in without waiting on the phone.
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[#52514B] tabular-nums">
              <span className="font-semibold text-[#161614]">4.7 ★</span>
              <span aria-hidden="true">·</span>
              <span>1,538 Google reviews</span>
              <span aria-hidden="true">·</span>
              <span>E£200–1,000 per person</span>
              <span aria-hidden="true">·</span>
              <span>Open · Closes 2 AM</span>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <a
                href="#menu"
                className="inline-flex items-center gap-2 rounded-lg bg-[#1F4E3D] px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-[#173B2E] whitespace-nowrap shrink-0"
              >
                <span>Order Online Now</span>
                <ArrowDownRight className="h-4 w-4" aria-hidden="true" />
              </a>

              <a
                href="tel:01222204651"
                className="inline-flex items-center gap-2 rounded-lg border border-[#D4D1C7] bg-white px-5 py-3 text-sm font-medium text-[#161614] transition-colors hover:bg-[#F2F1ED] whitespace-nowrap shrink-0"
              >
                <Phone className="h-4 w-4 text-[#1F4E3D]" aria-hidden="true" />
                <span className="tabular-nums">012 22204651</span>
              </a>

              <a
                href="https://www.google.com/maps/search/?api=1&query=Coco+Restaurants+Madinaty+4J5G%2B98+Second+New+Cairo"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1F4E3D] underline-offset-4 hover:underline whitespace-nowrap shrink-0"
              >
                <MapPin className="h-4 w-4" aria-hidden="true" />
                <span>Directions</span>
              </a>
            </div>
          </div>

          <div className="mt-10 grid grid-cols-3 gap-6 border-t border-[#E5E3DC] pt-6">
            <div>
              <p className="text-xs font-medium text-[#6B6A63]">Service Options</p>
              <p className="mt-1 text-sm font-semibold text-[#161614]">
                Delivery, Takeaway &amp; Dine-in
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-[#6B6A63]">Evening Hours</p>
              <p className="mt-1 text-sm font-semibold text-[#161614] tabular-nums">
                Open until 2:00 AM
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-[#6B6A63]">Location</p>
              <p className="mt-1 text-sm font-semibold text-[#161614]">
                Gold&apos;s Gym, Madinaty
              </p>
            </div>
          </div>
        </div>

        <div className="lg:col-span-6">
          <div className="relative h-72 overflow-hidden rounded-xl bg-[#EFECE6] sm:h-96 lg:h-full lg:min-h-[430px]">
            <DishImage
              src="/src/assets/images/hero_coco_dining_1795014901432.jpg"
              alt="Coco Restaurants Madinaty dining table spread with Coco Burger, grilled chicken, and iced coffee"
              className="h-full w-full object-cover"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
