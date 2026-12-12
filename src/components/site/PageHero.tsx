import { SplitWords, Eyebrow } from "./Reveal";
import { R2Image } from "@/components/site/R2Image";

export function PageHero({ eyebrow, title, text, image }: { eyebrow: string; title: string; text: string; image: string }) {
  return (
    <section className="relative overflow-hidden bg-ink pt-40 pb-24 text-ink-foreground">
      <R2Image src={image} alt="" className="absolute inset-0 h-full w-full object-cover opacity-40" fetchPriority="high" />
      <div className="absolute inset-0 bg-linear-to-b from-ink/60 via-ink/40 to-ink" />
      <div className="relative mx-auto max-w-7xl px-5 lg:px-8">
        <Eyebrow className="text-gold">{eyebrow}</Eyebrow>
        <h1 className="mt-5 max-w-4xl text-5xl font-light leading-[1.02] md:text-7xl"><SplitWords text={title} /></h1>
        <p className="mt-6 max-w-xl text-lg text-ink-foreground/75">{text}</p>
      </div>
    </section>
  );
}
