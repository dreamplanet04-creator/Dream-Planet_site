import { createFileRoute } from "@tanstack/react-router";
import { Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import { usePublicSettings } from "@/lib/api/queries";
import { publicPhoneNumbers, telephoneHref, whatsappHref } from "@/lib/public-settings";
import { img } from "@/lib/images";
import { PageHero } from "@/components/site/PageHero";
import { EnquiryForm } from "@/components/site/EnquiryForm";
import { BorderBeam } from "@/components/site/BorderBeam";
import { JourneyFeature } from "@/components/site/JourneyFeature";

export const Route = createFileRoute("/contact")({
  head: () => ({ meta: [
    { title: "Contact our travel planners" },
    { name: "description", content: "Get in touch with our travel planning team." },
    { property: "og:title", content: "Contact our travel planners" },
    { property: "og:description", content: "Talk to a travel planner today." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: Contact,
});

function Contact() {
  const settingsQuery = usePublicSettings();
  const business = settingsQuery.data?.business;
  const phones = publicPhoneNumbers(business);
  const whatsapp = whatsappHref(business?.whatsapp);

  return (
    <>
      <PageHero eyebrow="Contact" title="Let's talk about where you're going." text="Call, WhatsApp, drop by the office or leave a note — whichever feels easiest." image={img.kerala} />
      <section className="mx-auto grid max-w-7xl gap-12 px-5 py-20 lg:grid-cols-[1fr_1.3fr] lg:px-8">
        <div className="space-y-4">
          {phones.length > 0 && <div className="flex gap-4 rounded-2xl bg-secondary p-6"><Phone className="h-6 w-6 text-primary" /><span><span className="block font-display text-xl">Call us</span>{phones.map((phone) => {
            const href = telephoneHref(phone);
            return href ? <a key={phone} href={href} className="mr-2 inline-block hover:text-primary">{phone}</a> : null;
          })}</span></div>}
          {whatsapp && <a href={whatsapp} target="_blank" rel="noreferrer" className="flex gap-4 rounded-2xl bg-secondary p-6 hover:ring-2 hover:ring-primary"><MessageCircle className="h-6 w-6 text-primary" /><span><span className="block font-display text-xl">WhatsApp</span>Chat with a planner</span></a>}
          {business?.email && <a href={`mailto:${business.email}`} className="flex gap-4 rounded-2xl bg-secondary p-6 hover:ring-2 hover:ring-primary"><Mail className="h-6 w-6 text-primary" /><span><span className="block font-display text-xl">Email</span>{business.email}</span></a>}
          {business?.address && <div className="flex gap-4 rounded-2xl bg-ink p-6 text-ink-foreground"><MapPin className="h-6 w-6 shrink-0 text-primary" /><span><span className="block font-display text-xl">Visit</span>{business.address}</span></div>}
          {settingsQuery.isPending && <p className="text-sm text-muted-foreground" role="status">Loading public contact details…</p>}
          {settingsQuery.isSuccess && phones.length === 0 && !whatsapp && !business?.email && !business?.address && <p className="text-sm text-muted-foreground" role="status">No public contact details are available right now.</p>}
          <div className="relative rounded-2xl border border-dashed border-border p-6">
            <BorderBeam />
            <p className="font-display text-xl">Request a callback</p>
            <div className="mt-4"><EnquiryForm kind="callback" fields={["name", "phone"]} submitLabel="Call me back" /></div>
          </div>
        </div>
        <div className="relative rounded-[2rem] bg-card p-8 shadow-(--shadow-float) ring-1 ring-border">
          <BorderBeam />
          <h2 className="text-3xl font-light">Send us a message</h2>
          <div className="mt-6"><EnquiryForm kind="contact" fields={["name", "phone", "email", "destination", "message"]} /></div>
        </div>
      </section>
      <JourneyFeature
        eyebrow="Whenever you're ready"
        title="Your next adventure starts here."
        description="Whether you have a destination in mind or just a feeling, our travel planners can help you find the right way there."
        linkText="Plan a trip"
      />
    </>
  );
}
