import LandingReveal from "./LandingReveal";
import Link from "next/link";
import { CalendarDays, WashingMachine, Radar, ShoppingBag } from "lucide-react";

const steps = [
  {
    number: "01",
    icon: CalendarDays,
    title: "Submit Your Order",
    description:
      "Fill out the booking form with your laundry details and preferred pickup time.",
  },
  {
    number: "02",
    icon: WashingMachine,
    title: "Laundry is Processed",
    description:
      "Our team accepts your order and begins the cleaning process right away.",
  },
  {
    number: "03",
    icon: Radar,
    title: "Track Your Laundry",
    description:
      "Use your unique tracking link to monitor your order in real time.",
  },
  {
    number: "04",
    icon: ShoppingBag,
    title: "Pick Up When Ready",
    description:
      "We'll notify you when your laundry is clean and ready for pickup.",
  },
];

export default function HowItWorks() {
  return (
    <section id="how-it-works" className="landing-section landing-process" aria-labelledby="process-title">
      <div className="landing-container">
        <LandingReveal className="landing-section-heading landing-process-heading">
          <span className="landing-eyebrow">
            From your to-do list to freshly folded
          </span>
          <h2 id="process-title">
            How It Works
          </h2>
          <p>
            A simple routine. A fresh finish. Follow your laundry every step of the way.
          </p>
        </LandingReveal>

        <LandingReveal className="landing-timeline">
          <svg className="landing-process-path" viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
            <path d="M125 50C210 5 290 95 375 50S540 5 625 50S790 95 875 50" pathLength="1" />
          </svg>
          <ol>
            {steps.map((step, index) => {
              const Icon = step.icon;
              return (
                <li key={step.number} className="landing-step">
                  <LandingReveal delay={index * 100}>
                    <span className="landing-step-marker">
                      <Icon size={27} strokeWidth={1.7} aria-hidden="true" />
                      <span className="landing-step-number">{step.number}</span>
                    </span>
                    <h3>{step.title}</h3>
                    <p>{step.description}</p>
                  </LandingReveal>
                </li>
              );
            })}
          </ol>
        </LandingReveal>
        <LandingReveal className="landing-process-followup">
          <span>Already booked? Your next update is just a tap away.</span>
          <Link href="/tracking"><Radar size={17} strokeWidth={1.7} aria-hidden="true" />Track your laundry</Link>
        </LandingReveal>
      </div>
    </section>
  );
}
