const rules = [
  { when: "Pings stop arriving", then: "The driver is marked offline and Waystone starts predicting their position.", level: "Warning", tone: "warn" },
  { when: "No movement for 45 minutes", then: "Weather and road incidents nearby are checked, so the alert can say why.", level: "Warning", tone: "warn" },
  { when: "Recent speed is too slow for the ETA", then: "The alert says how many hours late the shipment is likely to be.", level: "Warning", tone: "warn" },
  { when: "No movement for 2 hours", then: "The shipment is escalated and listed in the war room.", level: "Critical", tone: "bad" },
  { when: "The driver reconnects", then: "The live position takes over from the predicted one.", level: "Info", tone: "info" },
];

export default function AlertRules() {
  return (
    <section className="wrap py-20 sm:py-28">
      <div className="grid gap-10 lg:grid-cols-[1fr_2fr] lg:gap-16">
        <div>
          <h2 className="title">You hear about it before the customer does.</h2>
          <p className="mt-4 text-[var(--text-secondary)]">
            Every active shipment is checked once a minute against the same set of rules.
          </p>
        </div>
        <dl className="border-t-2 border-[var(--border-strong)]">
          {rules.map((r) => (
            <div key={r.when} className="grid gap-x-8 gap-y-1 border-b border-[var(--border)] py-5 sm:grid-cols-[1fr_1.4fr_84px]">
              <dt className="font-bold text-lg leading-snug">{r.when}</dt>
              <dd className="text-[var(--text-secondary)]">{r.then}</dd>
              <dd className={`status ${r.tone} self-start mt-1`}>{r.level}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
