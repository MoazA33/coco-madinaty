import { Clock, ExternalLink, MapPin, Phone, Star } from 'lucide-react';

const RATING_BARS = [
  { stars: 5, percent: 80 },
  { stars: 4, percent: 13 },
  { stars: 3, percent: 4 },
  { stars: 2, percent: 1.5 },
  { stars: 1, percent: 1.5 },
];

export function ReviewsAndVisitSection() {
  return (
    <section className="bg-[#F2F1ED]">
      <div className="mx-auto grid max-w-6xl grid-cols-1 gap-10 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:gap-12">
        {/* Reviews Column */}
        <div id="reviews" className="lg:col-span-6">
          <p className="text-xs font-medium text-[#52514B]">
            Guest Feedback · Google Review Summary
          </p>
          <h2 className="font-display mt-1.5 text-2xl font-semibold tracking-tight text-[#161614] sm:text-3xl">
            Rated 4.7 by 1,538 Guests
          </h2>

          <div className="mt-6 rounded-xl border border-[#E5E3DC] bg-[#FAFAF8] p-6">
            <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
              <div className="shrink-0 sm:border-r sm:border-[#E5E3DC] sm:pr-6">
                <div className="font-display text-5xl font-semibold text-[#161614] tabular-nums">
                  4.7
                </div>
                <div className="mt-2 flex items-center gap-1 text-[#A17435]" aria-label="4.7 out of 5 stars">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Star key={i} className="h-4 w-4 fill-current" aria-hidden="true" />
                  ))}
                </div>
                <p className="mt-1.5 text-xs text-[#52514B] tabular-nums">
                  1,538 reviews
                </p>
              </div>

              <div className="flex-1 space-y-2">
                {RATING_BARS.map((bar) => (
                  <div key={bar.stars} className="flex items-center gap-3 text-xs">
                    <span className="w-3 font-medium text-[#52514B] tabular-nums">
                      {bar.stars}
                    </span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#E5E3DC]">
                      <div
                        className="h-full rounded-full bg-[#1F4E3D]"
                        style={{ width: `${bar.percent}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-6 border-t border-[#E5E3DC] pt-5">
              <p
                dir="rtl"
                lang="ar"
                className="text-base leading-relaxed font-medium text-[#161614]"
              >
                &ldquo;كافي ممتاز و مشكور استاذ كريم و كل العاملين كانوا كلهم عشرة على عشرة&rdquo;
              </p>
              <p className="mt-2 text-xs text-[#52514B]">
                Verified Google Visitor Update · 3 weeks ago
              </p>
            </div>
          </div>
        </div>

        {/* Visit / Location Column */}
        <div id="visit" className="lg:col-span-6">
          <p className="text-xs font-medium text-[#52514B]">
            Location &amp; Hours · Second New Cairo
          </p>
          <h2 className="font-display mt-1.5 text-2xl font-semibold tracking-tight text-[#161614] sm:text-3xl">
            Visit Us in Madinaty
          </h2>

          <div className="mt-6 space-y-4 rounded-xl border border-[#E5E3DC] bg-[#FAFAF8] p-6">
            <div className="flex items-start gap-3.5">
              <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-[#1F4E3D]" aria-hidden="true" />
              <div>
                <p className="text-sm font-semibold text-[#161614]">
                  Located inside Gold&apos;s Gym
                </p>
                <p className="mt-0.5 text-sm text-[#52514B]">
                  4J5G+98, Second New Cairo, Cairo Governorate 4771203
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3.5 border-t border-[#E5E3DC] pt-4">
              <Clock className="mt-0.5 h-5 w-5 shrink-0 text-[#1F4E3D]" aria-hidden="true" />
              <div>
                <p className="text-sm font-semibold text-[#161614]">
                  Open Daily · Closes 2:00 AM
                </p>
                <p className="mt-0.5 text-sm text-[#52514B]">
                  Dine-in · Takeaway · E£200–1,000 per person
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3.5 border-t border-[#E5E3DC] pt-4">
              <Phone className="mt-0.5 h-5 w-5 shrink-0 text-[#1F4E3D]" aria-hidden="true" />
              <div>
                <p className="text-sm font-semibold text-[#161614]">
                  Reservations &amp; Direct Takeaway
                </p>
                <a
                  href="tel:01222204651"
                  className="mt-0.5 inline-block text-sm font-medium text-[#1F4E3D] underline-offset-4 hover:underline tabular-nums"
                >
                  012 22204651
                </a>
              </div>
            </div>

            <div className="border-t border-[#E5E3DC] pt-4">
              <a
                href="https://www.google.com/maps/search/?api=1&query=Coco+Restaurants+Madinaty+4J5G%2B98+Second+New+Cairo"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#1F4E3D] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#173B2E]"
              >
                <span>Open in Google Maps</span>
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
