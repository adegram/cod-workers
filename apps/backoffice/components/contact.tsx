import { Phone } from "lucide-react";

const button =
  "inline-flex h-11 items-center justify-center rounded-button border border-line bg-card px-4 text-sm font-semibold";

export const CallButton = ({ name, phone }: { name: string; phone: string }) => (
  <a
    href={`tel:${phone}`}
    aria-label={`Call ${name}`}
    className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-line bg-card"
  >
    <Phone aria-hidden className="size-5" />
  </a>
);

export const ContactLinks = ({ phone, whatsapp }: { phone: string; whatsapp: string }) => (
  <>
    <a href={`tel:${phone}`} className={button}>
      Call
    </a>
    <a
      href={`https://wa.me/${whatsapp.replace(/\D/g, "")}`}
      target="_blank"
      rel="noreferrer"
      className={button}
    >
      WhatsApp
    </a>
  </>
);
